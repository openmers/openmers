import { z } from "zod"
import { appIconSchema } from "../shared/appIconSchema"

/** Where files were read on GitHub; `ref` NULL is the default branch, `folder` empty the root. */
export const sourceSchema = z.object({
  repo: z.string(),
  ref: z.string().nullable(),
  folder: z.string(),
  commit: z.string(),
})

/** What a person reads before a draft of a small app goes live. */
export const reviewSchema = z.object({
  id: z.string(),
  app: z.object({ key: z.string(), name: z.string(), icon: appIconSchema }),
  status: z.enum(["open", "applied", "discarded"]),
  /** Send it back with `apply`: only what was reviewed goes live. */
  revision: z.number().int(),
  liveVersion: z.number().int().nullable(),
  outdated: z.boolean(),
  /** NULL for files written here or uploaded. */
  source: sourceSchema.nullable(),
  /** What has to be fixed before the draft can go live. */
  problems: z.array(z.string()),
  files: z.array(z.object({ name: z.string(), bytes: z.number().int() })),
  changes: z.array(
    z.object({
      name: z.string(),
      before: z.string().nullable(),
      after: z.string().nullable(),
    }),
  ),
  permissions: z.object({
    added: z.array(z.string()),
    removed: z.array(z.string()),
    kept: z.array(z.string()),
  }),
  functions: z.array(z.string()),
  events: z.array(z.object({ on: z.string(), run: z.string() })),
  schedules: z.array(z.object({ cron: z.string(), run: z.string() })),
  hasPage: z.boolean(),
  /** Whether it may write lines on orders for their buyers, send buyers e-mail, and give store credit. */
  buyers: z.object({
    orderInfo: z.boolean(),
    mail: z.boolean(),
    credit: z.object({ dailyMax: z.number().int(), currency: z.string() }).nullable(),
  }),
  /** Outside services its functions talk to; `ready`: the key it needs is saved for that host. */
  services: z.array(z.object({ host: z.string(), key: z.string().nullable(), ready: z.boolean() })),
  /** What it shows to visitors of the shop, and what anyone may run; NULL for nothing. */
  storefront: z
    .object({
      pages: z.array(z.object({ path: z.string(), title: z.string() })),
      product: z.boolean(),
      functions: z.array(z.string()),
    })
    .nullable(),
  /** What it adds to the checkout; NULL for nothing. `passOnFailure` is the choice made for the live version. */
  checkout: z
    .object({
      fields: z.array(z.object({ label: z.string(), required: z.boolean() })),
      rule: z.string().nullable(),
      passOnFailure: z.boolean(),
    })
    .nullable(),
})
