import { visitSalts } from "@openmers/db"
import { eq, sql } from "drizzle-orm"
import { channelDay } from "../../../lib/channelDay"
import { type Platform, sqlStatement } from "../../../platform"

export const VISIT_STEPS = ["page", "product", "cart", "checkout", "order"] as const
export type VisitStep = (typeof VISIT_STEPS)[number]

export type VisitInput = {
  channel: { id: number; timezone: string }
  /** Address and browser of the visitor; only hashed, never stored. */
  client: string
  agent: string
  path: string
  step: VisitStep
  /** `utm_source`, or the site the visitor came from. */
  source: string
  /** `utm_campaign` of the link. */
  campaign?: string
  country: string | null
  /** Number of the order just placed, on the page that thanks for it. */
  order?: string
  /** What was typed in the shop's search, and whether it found anything. */
  search?: { term: string; found: boolean }
}

const ROBOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|curl|wget|python|axios/i
const ORDER_MS = 60 * 60_000
const PHONE = /mobi|android|iphone|ipad/i

type Salt = { day: string; salt: Promise<string> }
const salts = new WeakMap<object, Salt>()

async function readSalt(p: Pick<Platform, "db" | "atomic">, day: string): Promise<string> {
  await p.atomic([
    p.db
      .insert(visitSalts)
      .values({ day, salt: crypto.randomUUID() })
      .onConflictDoNothing()
      .toSQL(),
  ])
  const [row] = await p.db.select().from(visitSalts).where(eq(visitSalts.day, day)).limit(1)
  if (!row) throw new Error("missing visit salt")
  return row.salt
}

/** The day's random salt, read once per process and day. */
function saltOf(p: Pick<Platform, "db" | "atomic">, day: string): Promise<string> {
  const known = salts.get(p.db)
  if (known?.day === day) return known.salt
  const salt = readSalt(p, day)
  salts.set(p.db, { day, salt })
  salt.catch(() => salts.delete(p.db))
  return salt
}

async function hash(text: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))
  return [...new Uint8Array(bytes).slice(0, 12)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
}

/** The term as it is counted; `null` for one that tells who is asking. */
export function searchTerm(typed: string): string | null {
  const term = typed.trim().replace(/\s+/g, " ").toLowerCase().slice(0, 100)
  return term === "" || /\S@\S/.test(term) || /^\+[\d\s()-]{7,}$/.test(term) ? null : term
}

/** Counts one opened page. Robots and visitors without an address are left out. */
export async function recordVisit(
  p: Pick<Platform, "db" | "atomic">,
  input: VisitInput,
  now: number,
): Promise<boolean> {
  if (input.client === "unknown" || !input.agent || ROBOT.test(input.agent)) return false
  const { id, timezone } = input.channel
  const day = channelDay(now, timezone)
  // the salt follows the UTC day, so channels in other time zones share it
  const salt = await saltOf(p, new Date(now).toISOString().slice(0, 10))
  const visitor = await hash([salt, id, day, input.client, input.agent].join("|"))
  const step = VISIT_STEPS.indexOf(input.step)
  const term = input.search ? searchTerm(input.search.term) : null
  // the last way in counts; opening another page of the shop is not one
  const came = sql`(excluded."source" <> '' OR excluded."campaign" <> '')`
  const device = PHONE.test(input.agent) ? "mobile" : "desktop"
  await p.atomic([
    sqlStatement(sql`INSERT INTO "visits" ("channel_id", "day", "visitor", "step", "page_views", "path",
        "source", "campaign", "country", "device", "last_seen_at")
      VALUES (${id}, ${day}, ${visitor}, ${step}, 1, ${input.path}, ${input.source},
        ${input.campaign ?? ""}, ${input.country}, ${device}, ${now})
      ON CONFLICT ("channel_id", "day", "visitor") DO UPDATE SET
        "step" = max("step", excluded."step"), "page_views" = "page_views" + 1,
        "source" = CASE WHEN ${came} THEN excluded."source" ELSE "source" END,
        "campaign" = CASE WHEN ${came} THEN excluded."campaign" ELSE "campaign" END,
        "path" = excluded."path", "last_seen_at" = excluded."last_seen_at"`),
    ...(input.order
      ? [
          // a fresh order only: an old one opened again keeps what it came from
          sqlStatement(sql`INSERT INTO "order_sources" ("order_id", "source", "campaign")
            SELECT o."id", v."source", v."campaign" FROM "orders" o
            JOIN "visits" v ON v."channel_id" = ${id} AND v."day" = ${day} AND v."visitor" = ${visitor}
            WHERE o."channel_id" = ${id} AND o."number" = ${input.order} AND o."placed_at" > ${now - ORDER_MS}
            ON CONFLICT ("order_id") DO NOTHING`),
        ]
      : []),
    ...(term === null
      ? []
      : [
          sqlStatement(sql`INSERT INTO "search_terms" ("channel_id", "day", "term", "searches", "misses")
            VALUES (${id}, ${day}, ${term}, 1, ${input.search?.found ? 0 : 1})
            ON CONFLICT ("channel_id", "day", "term") DO UPDATE SET
              "searches" = "searches" + 1, "misses" = "misses" + excluded."misses"`),
        ]),
  ])
  return true
}

const KEEP_DAYS = 400
const DAY_MS = 86_400_000

/** Drops old visits, and the salts no running day needs any more. */
export async function purgeVisits(p: Pick<Platform, "atomic">, now: number): Promise<number> {
  const dayAt = (at: number) => new Date(at).toISOString().slice(0, 10)
  await p.atomic([
    sqlStatement(sql`DELETE FROM "visit_salts" WHERE "day" < ${dayAt(now - DAY_MS)}`),
    sqlStatement(sql`DELETE FROM "search_terms" WHERE "day" < ${dayAt(now - KEEP_DAYS * DAY_MS)}`),
    sqlStatement(sql`DELETE FROM "visits" WHERE "last_seen_at" < ${now - KEEP_DAYS * DAY_MS}`),
  ])
  return 0
}
