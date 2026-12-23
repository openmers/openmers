import {
  CopyError,
  type DatabaseCopy,
  type Platform,
  publicData,
  type Storage,
  type StoreAppCode,
  StoreAppError,
  sqlStatement,
} from "@openmers/core"
import { sql } from "drizzle-orm"
import { createCommerceConfig } from "../../commerce/config"
import { withIssues } from "../../features/agent/tools/registry"
import { rpcAdminRoutes, rpcInvoker } from "../../rpc"
import { backgroundAdminContext } from "../../rpc/background"
import type { ApiContext } from "../../rpc/base"
import { runFunction } from "./runFunction"
import { resultView } from "./views"

export type RehearsalStep =
  | { run: string; input?: unknown; customer?: string }
  | { call: string; input?: unknown }

type Done = ReturnType<typeof resultView> & { step: string }

/** Events of one step can start functions whose changes bring events again; a circle ends here. */
const MAX_EVENT_RUNS = 20

const closed = async (): Promise<never> => {
  throw new Error("files cannot be changed in a trial")
}
const NO_STORAGE: Storage = {
  put: closed,
  get: closed,
  delete: closed,
  head: closed,
  signedUrl: closed,
  // reading the shop shows its images as always; the address is not opened here
  url: (key) => `/storage/${key}`,
}

/** The shop on the copy: no key, no way out, and no cache or queue that the live shop uses. */
function platformOn(copy: DatabaseCopy, live: Platform): Platform {
  return {
    db: copy.db,
    readDb: copy.readDb,
    atomic: copy.atomic,
    batch: copy.batch,
    storage: NO_STORAGE,
    cache: {
      get: async () => undefined,
      set: async () => undefined,
      delete: async () => undefined,
    },
    purge: async () => undefined,
    enqueue: async () => undefined,
    rateLimit: live.rateLimit,
    entitlements: live.entitlements,
    secrets: {},
    codeRunner: live.codeRunner,
  }
}

const failed = (error: unknown): Omit<Done, "step"> => ({
  ok: false,
  output: null,
  error: "FAILED",
  message: error instanceof Error ? withIssues(error) : "it failed",
  logs: [],
})

/** One of the agent's own calls to the shop, with the rights of the person behind the trial. */
async function callShop(context: ApiContext, name: string, input: unknown) {
  const path = name.split(".")
  const tool = rpcAdminRoutes.get(`POST /admin/${path.join("/")}`)?.agentTool
  if (!tool) return failed(new Error(`no such call: ${name}`))
  if (tool.risk === "external") return failed(new Error(`${name} reaches people outside the shop`))
  try {
    const output = await rpcInvoker(context)(["admin", ...path], input ?? {})
    return { ok: true, output, error: null, message: null, logs: [] }
  } catch (error) {
    return failed(error)
  }
}

async function onCopy(
  live: ApiContext,
  copy: DatabaseCopy,
  app: StoreAppCode,
  steps: readonly RehearsalStep[],
) {
  const { admin, ctx, now } = live
  if (!admin) throw new Error("a trial needs the admin who asks for it")
  const platform = platformOn(copy, live.platform)
  const base = await backgroundAdminContext(platform, {
    adminUserId: admin.id,
    channelId: ctx.channel.id,
    now,
    commerce: createCommerceConfig({ platform }),
  })
  if (!base) throw new Error("the copy has no such admin")
  // the rights of this request, which may be fewer than the person's own
  const context: ApiContext = { ...base, admin, internalAdmin: admin }

  const done: Done[] = []
  const runApp = async (step: string, name: string, input: unknown, customer?: string) => {
    const call = { name, input, customer: customer ? { id: customer } : null }
    const trial = { services: live.platform }
    const result = await runFunction(context, app, { ...call, trial }).then(resultView, failed)
    done.push({ step, ...result })
  }
  let seen = 0
  let eventRuns = 0
  /** Hands new events to the draft's functions, as the shop does for a live app. */
  const deliver = async () => {
    for (;;) {
      const [events = []] = await platform.batch([
        sqlStatement(sql`SELECT "id", "public_id", "event", "payload" FROM "outbox"
          WHERE "id" > ${seen} ORDER BY "id"`),
      ])
      if (events.length === 0) return
      seen = Number(events.at(-1)?.id)
      for (const { event, public_id: id, payload } of events) {
        const data = publicData(JSON.parse(String(payload)))
        for (const { on, run } of app.manifest.events) {
          if (on !== event) continue
          eventRuns += 1
          if (eventRuns > MAX_EVENT_RUNS) return
          await runApp(`${on} → ${run}`, run, { id, event, data })
        }
      }
    }
  }
  for (const step of steps) {
    if ("run" in step) await runApp(step.run, step.run, step.input ?? null, step.customer)
    else done.push({ step: step.call, ...(await callShop(context, step.call, step.input)) })
    await deliver()
  }

  const mayReadLog = admin.permissions.has("audit:read")
  const [changes = [], started = []] = await platform.batch([
    sqlStatement(sql`SELECT "action", "entity_public_id", "after" FROM "audit_log"
      ORDER BY "seq" LIMIT 100`),
    sqlStatement(sql`SELECT "event", json_extract("payload", '$.type') AS "type",
        json_extract("payload", '$.channel') AS "channel", count(*) AS "n" FROM "outbox"
      WHERE "kind" IN ('event', 'notify', 'webhook') GROUP BY 1, 2, 3 ORDER BY min("id") LIMIT 100`),
  ])
  return {
    steps: done,
    changes: changes.map((row) => ({
      action: String(row.action),
      entity: row.entity_public_id === null ? null : String(row.entity_public_id),
      after: mayReadLog && row.after !== null ? String(row.after).slice(0, 500) : null,
    })),
    started: started.map(({ event, type, channel, n }) => ({
      what: [type ?? event, typeof channel === "string" ? channel : null]
        .filter(Boolean)
        .join(", "),
      times: Number(n),
    })),
  }
}

/**
 * Tries a draft where it may change the shop: on a copy of the database that is thrown away afterwards.
 * Payment providers, mail, files and webhooks cannot be reached from there.
 */
export async function rehearse(
  live: ApiContext,
  app: StoreAppCode,
  steps: readonly RehearsalStep[],
) {
  const { copies } = live.platform
  if (!copies) throw new StoreAppError("OFF", "this server cannot make a copy of the shop")
  const copy = await copies.open().catch((error) => {
    throw error instanceof CopyError ? new StoreAppError("OFF", error.message) : error
  })
  try {
    return await onCopy(live, copy, app, steps)
  } finally {
    await copy.close()
  }
}
