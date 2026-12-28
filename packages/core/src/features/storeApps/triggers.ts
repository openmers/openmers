import {
  orders,
  products,
  productVariants,
  storeAppDrafts,
  storeApps,
  storeAppVersions,
} from "@openmers/db"
import { and, asc, eq, sql } from "drizzle-orm"
import { matchesCron, utcMinuteKey, wallClock } from "../../lib/cron"
import type { AtomicStatement, Platform } from "../../platform"
import { newPublicId } from "../ids"
import { enqueueStatement } from "../outbox"
import { STOP_AFTER } from "./health"
import type { StoreAppManifest } from "./manifest"

/** Outbox topic of one function run; the row brings retries, a limit and a place in the admin. */
export const STORE_APP_RUN = "storeApp.run"

/** In place of a function name: the daily check. No function can have this name. */
export const STORE_APP_CHECK = "#check"
/** Early, before most shops open. */
const CHECK_CRON = "17 5 * * *"
/** The same for an app of the app store: takes its newest version, every hour. */
export const STORE_APP_UPDATE = "#update"
const UPDATE_CRON = "37 * * * *"

export type StoreAppRunPayload = {
  app: string
  run: string
  channelId: number
  input: StoreAppTriggerInput
}

/** What the function receives. `id` stays the same when a run is tried again. */
export type StoreAppTriggerInput = {
  id: string
  /** `schedule`, or the event's name. */
  event: string
  /** Public ids of the event (`{ order: "ord_..." }`), or the planned minute of a schedule. */
  data: Record<string, string>
}

type P = Pick<Platform, "db" | "atomic">
type LiveApp = {
  key: string
  manifest: StoreAppManifest
  liveSince: number
  stopped: boolean
  fromStore: boolean
}

async function liveApps(p: Pick<Platform, "db">): Promise<LiveApp[]> {
  const rows = await p.db
    .select({
      key: storeApps.key,
      manifest: storeAppVersions.manifest,
      liveSince: storeAppVersions.createdAt,
      failures: storeApps.failures,
      fromStore: sql<number>`EXISTS (SELECT 1 FROM ${storeAppDrafts} WHERE ${storeAppDrafts.appId} = ${storeApps.id}
        AND ${storeAppDrafts.status} = 'applied' AND ${storeAppDrafts.source} IS NOT NULL)`,
    })
    .from(storeApps)
    .innerJoin(
      storeAppVersions,
      and(
        eq(storeAppVersions.appId, storeApps.id),
        eq(storeAppVersions.number, storeApps.currentVersion),
      ),
    )
    .where(eq(storeApps.enabled, true))
    .orderBy(asc(storeApps.id))
  // checked by `parseManifest` before it was stored
  return rows.map(({ failures, fromStore, ...row }) => ({
    ...row,
    fromStore: Boolean(fromStore),
    manifest: row.manifest as StoreAppManifest,
    stopped: failures >= STOP_AFTER,
  }))
}

/** The same cause always gets the same id, so a retried event or a second tick adds no second run. */
async function runStatement(
  p: P,
  cause: string,
  job: Omit<StoreAppRunPayload, "input"> & { input: Omit<StoreAppTriggerInput, "id"> },
  now: number,
): Promise<AtomicStatement> {
  const text = new TextEncoder().encode(`${cause}:${job.app}:${job.run}`)
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", text))
  const publicId = newPublicId("evt_", (length) => digest.slice(0, length))
  const payload = { ...job, input: { id: publicId, ...job.input } }
  const insert = enqueueStatement(
    p.db,
    { publicId, kind: "event", event: STORE_APP_RUN, payload },
    now,
  )
  return { ...insert, sql: `${insert.sql} on conflict do nothing` }
}

/** Numeric ids are internal and stay out of what an app sees. */
export const publicData = (payload: Record<string, unknown>) =>
  Object.fromEntries(
    Object.entries(payload).filter((entry): entry is [string, string] => {
      return typeof entry[1] === "string"
    }),
  )

/** `stock.low` carries the variant by its internal number; an app needs the ids it can ask the shop with. */
async function variantIds(p: P, { variant }: Record<string, unknown>) {
  if (typeof variant !== "number") return {}
  const [row] = await p.db
    .select({ product: products.publicId, variant: productVariants.publicId })
    .from(productVariants)
    .innerJoin(products, eq(products.id, productVariants.productId))
    .where(eq(productVariants.id, variant))
    .limit(1)
  return row ?? {}
}

async function channelOf(p: P, payload: Record<string, unknown>, fallback: number) {
  if (typeof payload.channel === "number") return payload.channel
  if (typeof payload.order !== "string") return fallback
  const [row] = await p.db
    .select({ channelId: orders.channelId })
    .from(orders)
    .where(eq(orders.publicId, payload.order))
    .limit(1)
  return row?.channelId ?? fallback
}

/** Queues a run of every live app function that listens to the event; answers how many. */
export async function queueEventRuns(
  p: P,
  event: { topic: string; publicId: string; payload: Record<string, unknown> },
  shop: { channelId: number },
  now: number,
): Promise<number> {
  const working = (await liveApps(p)).filter(({ stopped }) => !stopped)
  const runs = working.flatMap(({ key, manifest }) =>
    (manifest.events ?? [])
      .filter(({ on }) => on === event.topic)
      .map(({ run }) => ({ app: key, run })),
  )
  if (runs.length === 0) return 0
  const channelId = await channelOf(p, event.payload, shop.channelId)
  const ids = event.topic === "stock.low" ? await variantIds(p, event.payload) : {}
  const input = { event: event.topic, data: { ...publicData(event.payload), ...ids } }
  await p.atomic(
    await Promise.all(
      runs.map((run) => runStatement(p, event.publicId, { ...run, channelId, input }, now)),
    ),
  )
  return runs.length
}

/** The clock may tick only every five minutes, so a tick also looks back this far. */
const CATCH_UP_MINUTES = 4

/** Queues the scheduled functions that are due, once per planned minute; answers how many. */
export async function queueScheduledRuns(
  p: P,
  shop: { channelId: number; timeZone: string },
  now: number,
): Promise<number> {
  const statements: Promise<AtomicStatement>[] = []
  const minutes = Array.from({ length: CATCH_UP_MINUTES + 1 }, (_, back) => now - back * 60_000)
  for (const { key, manifest, liveSince, stopped, fromStore } of await liveApps(p)) {
    const planned = stopped ? [] : (manifest.schedules ?? [])
    const own = [{ cron: CHECK_CRON, run: STORE_APP_CHECK }]
    if (fromStore) own.push({ cron: UPDATE_CRON, run: STORE_APP_UPDATE })
    for (const { cron, run } of [...planned, ...own]) {
      const due = minutes.find(
        (minute) => minute >= liveSince && matchesCron(cron, wallClock(minute, shop.timeZone)),
      )
      if (due === undefined) continue
      // the shop's own clock, so the hour that repeats in autumn does not repeat the job
      const minute = utcMinuteKey(wallClock(due, shop.timeZone))
      const input = { event: "schedule", data: { planned: minute } }
      const job = { app: key, run, channelId: shop.channelId, input }
      statements.push(runStatement(p, `${cron}:${minute}`, job, now))
    }
  }
  if (statements.length > 0) await p.atomic(await Promise.all(statements))
  return statements.length
}
