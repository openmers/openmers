import { parseProductCsv } from "@openmers/core"

type Json = Record<string, unknown>
type GuardResult = { input: unknown } | { error: "PUBLISH_FORBIDDEN" }

/** Tools that always publish or activate: they need `agent:publish` whatever the input. */
const ALWAYS_PUBLISH = new Set(["themes_publishBuild", "themes_publishSettings", "themes_rollback"])

function itemsOf(args: Json): Json[] {
  return Array.isArray(args.items) ? (args.items as Json[]) : []
}

function patchOf(args: Json): Json {
  return (args.patch ?? {}) as Json
}

function csvPublishes(args: Json): boolean {
  if (args.dryRun === true || typeof args.csv !== "string") return false
  const parsed = parseProductCsv(args.csv, "en")
  return parsed.entries.some((entry) => entry.input.status === "active")
}

/** A price file changes what shoppers pay, like `prices_set`: it waits for the same approval. */
export function importsPrices(name: string, json: string): boolean {
  if (name !== "products_importCsv") return false
  let args: Json
  try {
    args = JSON.parse(json) as Json
  } catch {
    return false
  }
  if (args?.dryRun === true || typeof args?.csv !== "string") return false
  return parseProductCsv(args.csv, "en").entries.some((entry) => entry.price !== undefined)
}

/** A future publish date is a scheduled publish. */
function schedules(args: Json, now: number): boolean {
  return typeof args.publishedAt === "number" && args.publishedAt > now
}

/** Whether this call would publish or activate a draft (conditional tools only when the input asks). */
export function publishes(name: string, input: unknown, now = Date.now()): boolean {
  if (ALWAYS_PUBLISH.has(name)) return true
  const args = (input ?? {}) as Json
  if (name === "products_upsertMany") {
    return itemsOf(args).some((item) => item.status === "active")
  }
  if (name === "products_update" || name === "products_updateMany") {
    return patchOf(args).status === "active"
  }
  if (name === "products_importCsv") return csvPublishes(args)
  if (name === "promotions_create" || name === "payment_methods_create") {
    return args.enabled === true
  }
  if (name === "promotions_update" || name === "payment_methods_update") {
    return patchOf(args).enabled === true
  }
  if (name === "pages_create") return args.status === "published"
  if (name === "pages_update") return patchOf(args).status === "published"
  if (name === "posts_create") return args.status === "published" || schedules(args, now)
  if (name === "posts_update") {
    const patch = patchOf(args)
    return patch.status === "published" || schedules(patch, now)
  }
  return false
}

/**
 * Draft-first guard at the tool boundary: a publish/activate call needs `agent:publish`; without it the
 * call is refused with PUBLISH_FORBIDDEN. Non-publishing creations are forced to a draft/disabled state.
 */
export function enforceDraft(name: string, input: unknown, canPublish = false): GuardResult {
  const args = (input ?? {}) as Json
  if (publishes(name, input)) {
    if (!canPublish) return { error: "PUBLISH_FORBIDDEN" }
    return { input }
  }
  if (name === "products_create") return { input: { ...args, status: "draft" } }
  if (name === "products_createMany") {
    return {
      input: { ...args, items: itemsOf(args).map((item) => ({ ...item, status: "draft" })) },
    }
  }
  if (name === "promotions_create") return { input: { ...args, enabled: false } }
  if (name === "payment_methods_create") return { input: { ...args, enabled: false } }
  return { input }
}
