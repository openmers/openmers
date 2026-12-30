import { APP_COLORS, APP_GLYPHS } from "@openmers/contract/appIcon"
import { z } from "zod"
import { isValidCron } from "../../lib/cron"
import { CORE_PERMISSIONS } from "../auth"
import { HOST, KEY_NAME } from "../serviceKeys"
import { checkoutSchema, localText } from "./checkoutManifest"
import { loadName, loadsOf, placesOf, storefrontSchema } from "./storefrontManifest"
import { StoreAppError } from "./types"

export const MANIFEST_FILE = "app.json"

/** What decides who may do what stays with people, whatever an app asks for. */
const NEVER = /^(admins|roles|apiKeys|secrets|apps|audit|agent|outbox|approvals):/
export const APP_PERMISSIONS = CORE_PERMISSIONS.filter((permission) => !NEVER.test(permission))

/** What an app can react to; the outbox brings each one to its functions. */
export const STORE_APP_EVENTS = [
  "order.placed",
  "order.amended",
  "order.fulfilled",
  "order.completed",
  "order.cancelled",
  "fulfillment.shipped",
  "fulfillment.delivered",
  "return.requested",
  "return.approved",
  "return.rejected",
  "refund.settled",
  "refund.failed",
  "review.pending",
  "stock.low",
] as const

const slug = z.string().regex(/^[a-zA-Z][a-zA-Z0-9_-]{0,39}$/, "use letters, digits, - and _")
export const FILE_NAME = /^(?!.*\.\.)[a-z0-9_-][a-zA-Z0-9_./-]{0,99}$/

const manifestSchema = z.strictObject({
  name: z.string().trim().min(1).max(60),
  description: z.string().trim().max(500).default(""),
  /** Its sign in the menu and in lists; every app's is drawn in the same style. */
  icon: z.strictObject({ glyph: z.enum(APP_GLYPHS), color: z.enum(APP_COLORS) }).optional(),
  /** What the functions may do in the shop. */
  permissions: z
    .array(z.enum(APP_PERMISSIONS as [string, ...string[]]))
    .max(40)
    .default([]),
  /** Kinds of records the app keeps, e.g. `note`. */
  records: z.array(slug).max(30).default([]),
  /** Function name → file whose default export runs. */
  functions: z
    .record(
      slug,
      z.strictObject({
        file: z
          .string()
          .regex(FILE_NAME)
          .regex(/\.[jt]s$/, "a .ts or .js file"),
      }),
    )
    .default({}),
  /** Admin page of the app: a component file, its default export is shown. */
  page: z
    .strictObject({ file: z.string().regex(/\.[jt]sx$/, "a .tsx or .jsx file"), load: loadName })
    .optional(),
  /** Functions run after something happened in the shop. */
  events: z
    .array(z.strictObject({ on: z.enum(STORE_APP_EVENTS), run: slug }))
    .max(30)
    .default([]),
  /** Functions run by the clock of the shop's own time zone, e.g. `0 9 * * 1`. */
  schedules: z
    .array(
      z.strictObject({
        cron: z.string().max(100).refine(isValidCron, "not a five-field cron expression"),
        run: slug,
      }),
    )
    .max(10)
    .default([]),
  checkout: checkoutSchema.optional(),
  storefront: storefrontSchema.optional(),
  /** What it may do for buyers: lines on their order, e-mails about an order or a booking, store credit. */
  buyers: z
    .strictObject({
      orderInfo: z.boolean().default(false),
      mail: z.boolean().default(false),
      /** Store credit it may give; `dailyMax` is the most one customer gets from it in a day, in minor units. */
      credit: z.strictObject({ dailyMax: z.number().int().min(1).max(100_000_000) }).optional(),
    })
    .default({ orderInfo: false, mail: false }),
  /** It sends the text messages of the shop: `send` gets one message at a time. */
  sms: z.strictObject({ send: slug }).optional(),
  /** Function of the daily check: it reads, and throws when something it needs has changed. */
  health: slug.optional(),
  /** Outside services its functions talk to, and the saved key each one needs. */
  services: z
    .array(
      z.strictObject({
        host: z.string().regex(HOST),
        key: z.string().regex(KEY_NAME).optional(),
        /** What the person who saves the key reads, e.g. "User name". */
        label: localText.optional(),
        /** The app goes live without this key, e.g. when it works with one of several services. */
        optional: z.boolean().optional(),
      }),
    )
    .max(10)
    .default([]),
})

export type StoreAppManifest = z.infer<typeof manifestSchema>

/** What a person must hold to apply the app or use its page; giving store credit counts as changing customers. */
export const rightsFor = ({ permissions, buyers }: StoreAppManifest): string[] => [
  ...new Set([...permissions, ...(buyers.credit ? ["customers:write"] : [])]),
]

/** Reads `app.json`; the message names the place, so an agent can repair its own mistake. */
export function parseManifest(text: string, files: readonly string[]): StoreAppManifest {
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    throw new StoreAppError("INVALID_INPUT", `${MANIFEST_FILE} is not valid JSON`)
  }
  const parsed = manifestSchema.safeParse(json)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    const path = issue?.path.join(".") || "(root)"
    throw new StoreAppError("INVALID_INPUT", `${MANIFEST_FILE} at ${path}: ${issue?.message}`)
  }
  for (const [name, { file }] of Object.entries(parsed.data.functions)) {
    if (!files.includes(file)) {
      throw new StoreAppError("INVALID_INPUT", `function ${name}: no file ${file}`)
    }
  }
  const { events, schedules, checkout, health, sms, storefront } = parsed.data
  const parts = [
    ...placesOf(parsed.data).map((place) => storefront?.[place]),
    ...(storefront?.pages ?? []),
  ]
  for (const view of [parsed.data.page, ...parts]) {
    if (view && !files.includes(view.file)) {
      throw new StoreAppError("INVALID_INPUT", `page: no file ${view.file}`)
    }
  }
  for (const [view, load] of Object.entries(loadsOf(parsed.data))) {
    if (storefront?.functions.includes(load)) continue
    const what = `${view} loads "${load}", so it has to be in storefront.functions`
    throw new StoreAppError("INVALID_INPUT", `${MANIFEST_FILE}: ${what}`)
  }
  const runs = [parsed.data.page?.load, ...[...events, ...schedules].map(({ run }) => run)]
  runs.push(...(storefront?.functions ?? []), checkout?.rule, health, sms?.send)
  for (const run of runs) {
    if (run === undefined) continue
    if (!Object.hasOwn(parsed.data.functions, run)) {
      throw new StoreAppError("INVALID_INPUT", `${MANIFEST_FILE}: no function ${run}`)
    }
  }
  return parsed.data
}
