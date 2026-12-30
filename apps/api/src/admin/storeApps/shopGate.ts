import {
  type CodeStore,
  claimRecord,
  getRecord,
  listRecords,
  type Platform,
  putRecord,
  type RecordScope,
  removeRecord,
  type StoreAppCode,
  setSmsReady,
  updateRecord,
} from "@openmers/core"
import { z } from "zod"
import { ignoredKeys } from "../../features/agent/tools/ignoredKeys"
import type { Invoke } from "../../features/agent/tools/invoke"
import { withIssues } from "../../features/agent/tools/registry"
import type { AdminRouteMeta } from "../../rpc/adminRoute"
import { appFetch, serviceStates } from "./services"
import { BUYER_CALLS, toBuyer } from "./toBuyer"

/** One run may ask the shop this many times; a loop gone wrong stops here. */
const MAX_CALLS = 200

const type = z.string()
const key = z.string()
const data = z.unknown()
const expiresAt = z.number().int().nullable().optional()

const smsReady = z.strictObject({ ready: z.boolean() })

const recordInputs = {
  get: z.strictObject({ type, key }),
  list: z.strictObject({
    type,
    prefix: z.string().optional(),
    after: z.string().optional(),
    limit: z.number().int().optional(),
  }),
  put: z.strictObject({ type, key, data, expiresAt }),
  claim: z.strictObject({ type, key, data, expiresAt }),
  update: z.strictObject({ type, key, data, ifVersion: z.number().int(), expiresAt }),
  remove: z.strictObject({ type, key }),
}

function parsed<T extends z.ZodType>(schema: T, input: unknown): z.output<T> {
  const result = schema.safeParse(input)
  if (result.success) return result.data
  const issue = result.error.issues[0]
  throw new Error(`invalid input: ${issue?.path.join(".") || "(root)"}: ${issue?.message}`)
}

async function records(scope: RecordScope, allowed: readonly string[], op: string, raw: unknown) {
  /** The kinds in the manifest are what a person reviewed, so nothing is kept outside them. */
  const input = <T extends z.ZodType<{ type: string }>>(schema: T) => {
    const value = parsed(schema, raw)
    if (!allowed.includes(value.type)) throw new Error(`app.json lists no records "${value.type}"`)
    return value
  }
  switch (op) {
    case "get": {
      const { type, key } = input(recordInputs.get)
      return getRecord(scope, type, key)
    }
    case "list": {
      const { type, ...options } = input(recordInputs.list)
      return listRecords(scope, type, options)
    }
    case "put":
      return putRecord(scope, input(recordInputs.put))
    case "claim":
      return claimRecord(scope, input(recordInputs.claim))
    case "update":
      return updateRecord(scope, input(recordInputs.update))
    case "remove": {
      const { type, key } = input(recordInputs.remove)
      return removeRecord(scope, type, key)
    }
    default:
      throw new Error(`no such call: records.${op}`)
  }
}

/**
 * The only door from an app's code to the shop. `records.*` is the app's own data; every other name is an
 * Admin procedure the agent could use too (`orders.list`), when the manifest holds its permission. While
 * a draft is tried the shop itself can only be read.
 */
export function shopGate(input: {
  scope: RecordScope
  app: Pick<StoreAppCode, "key" | "manifest" | "draftId">
  platform: Pick<Platform, "db" | "secrets" | "outside">
  /** For what reaches a buyer: the channel this runs in, and its clock. */
  shop: Parameters<typeof toBuyer>[1]
  /** On a copy of the shop, where even a draft reaches the buyers of the copy. */
  trial: boolean
  /** A draft being tried, or a checkout rule: the shop can be read, not changed. */
  readOnly: boolean
  routes: ReadonlyMap<string, AdminRouteMeta>
  invoke: Invoke
  /** Who presses the button; `null` when an event or the clock runs the app. */
  person: { id: string; name: string } | null
  /** The signed-in customer, when a visitor of the shop runs the app. */
  customer: { id: string } | null
}): CodeStore {
  const { scope, app, platform, readOnly, routes, invoke, person, customer, shop } = input
  let calls = 0
  return async (path, value) => {
    calls += 1
    if (calls > MAX_CALLS) throw new Error(`more than ${MAX_CALLS} calls in one run`)
    if (path === "me") return person
    if (path === "customer") return customer
    if (path === "shop") {
      const { defaultCurrency, defaultLang, timezone } = shop.channel
      return { currency: defaultCurrency, lang: defaultLang, timeZone: timezone }
    }
    if (path === "fetch") return appFetch(platform, app, value)
    if (path === "services") {
      const states = await serviceStates(platform, app.manifest.services)
      return states.map(({ host, key, ready }) => ({ host, key, ready }))
    }
    if (path === "sms.ready") {
      if (!app.manifest.sms) throw new Error('not allowed: sms.ready needs "sms" in app.json')
      return setSmsReady(scope, parsed(smsReady, value).ready)
    }
    if (BUYER_CALLS.has(path)) {
      if (readOnly && app.draftId === 0) throw new Error(`${path}: a checkout rule only reads`)
      return toBuyer(input.trial ? { ...app, draftId: 0 } : app, shop, path, value)
    }
    const segments = path.split(".")
    if (segments[0] === "records" && segments.length === 2) {
      return records(scope, app.manifest.records, segments[1] as string, value)
    }
    const route = routes.get(`POST /admin/${segments.join("/")}`)
    if (!route?.agentTool) throw new Error(`no such call: ${path}`)
    if (!app.manifest.permissions.includes(route.access)) {
      throw new Error(`not allowed: ${path} needs "${route.access}" in app.json permissions`)
    }
    if (readOnly && route.agentTool.risk !== "read") {
      throw new Error(
        `${path} changes the shop; a draft and a checkout rule can only read it; rehearse the draft instead`,
      )
    }
    // while it is written and tried only: a live app goes on as it did
    const ignored = app.draftId === 0 ? null : await ignoredKeys(route.input, value ?? {})
    if (ignored) throw new Error(`${path}: ${ignored}`)
    try {
      return await invoke(["admin", ...segments], value ?? {})
    } catch (error) {
      // names the wrong fields, so whoever writes the app can repair the call
      throw error instanceof Error ? new Error(withIssues(error)) : error
    }
  }
}
