import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"
import { reviewSchema } from "./storeAppsReview"

// Drafts of the shop's own small apps: written, tried and reviewed before a person applies them.

export const STORE_APP_EXAMPLES = [
  "appointments",
  "cart-share",
  "loyalty-points",
  "team-tasks",
] as const

export const appKey = z.string().min(1).max(40)
export const draftId = z.string().min(1).max(64)
const fileName = z.string().min(1).max(100)
export const okSchema = z.object({ ok: z.literal(true) })

export const runResultSchema = z.object({
  ok: z.boolean(),
  output: z.unknown(),
  error: z.string().nullable(),
  message: z.string().nullable(),
  logs: z.array(z.string()),
})

/** A view in the shop: `product`, or `page:` and its path. Without one the admin page is meant. */
export const viewName = z.string().min(1).max(80).optional()

export const adminStoreAppDrafts = {
  create: adminProcedure("apps:write")
    .meta(
      agentTool({
        risk: "write",
        summary:
          "Open a draft of a new app (new key, empty or from a ready example), of the live version, or with the files of an older version.",
      }),
    )
    .input(
      z.object({
        key: appKey,
        name: z.string().trim().min(1).max(60).optional(),
        version: z.number().int().min(1).optional(),
        /** Starts a new app with the files of a ready example. */
        example: z.enum(STORE_APP_EXAMPLES).optional(),
      }),
    )
    .output(z.object({ id: z.string() })),
  fromStore: adminProcedure("apps:write")
    .meta(
      agentTool({
        risk: "write",
        summary:
          "Open a draft of an app from the app store, by its key there (storeApps_catalog lists them).",
      }),
    )
    .input(z.object({ app: appKey }))
    .output(z.object({ id: z.string() })),
  update: adminProcedure("apps:write")
    .meta(
      agentTool({
        risk: "write",
        summary:
          "Bring a live app from the app store to its newest version. It is live at once (version) unless it asks for new rights or cannot work here: then it waits as a draft (id) for a person. Both null: up to date.",
      }),
    )
    .input(z.object({ key: appKey }))
    .output(z.object({ id: z.string().nullable(), version: z.number().int().nullable() })),
  review: adminProcedure("apps:read")
    .meta(
      agentTool({
        risk: "read",
        summary: "Read a draft: files, changes against the live version, permissions, problems.",
      }),
    )
    .input(z.object({ id: draftId }))
    .output(reviewSchema),
  files: {
    get: adminProcedure("apps:read")
      .meta(agentTool({ risk: "read", summary: "Read one file of an app draft, whole." }))
      .input(z.object({ id: draftId, name: fileName }))
      .output(z.object({ name: z.string(), text: z.string() })),
    write: adminProcedure("apps:write")
      .meta(
        agentTool({
          risk: "write",
          summary:
            "Write whole files of an app draft (text null deletes one); answers the problems left.",
        }),
      )
      .input(
        z.object({
          id: draftId,
          files: z
            .array(z.object({ name: fileName, text: z.string().max(524_288).nullable() }))
            .min(1)
            .max(50),
        }),
      )
      .output(z.object({ revision: z.number().int(), problems: z.array(z.string()) })),
  },
  try: adminProcedure("apps:write")
    .meta(
      agentTool({
        risk: "write",
        summary:
          "Run one function of a draft and read its output and logs. The shop can only be read; records stay in the draft.",
      }),
    )
    .input(
      z.object({
        id: draftId,
        run: z.string().min(1).max(40),
        input: z.unknown().optional(),
        /** As this customer, like a visitor who is signed in. */
        customer: z.string().min(1).max(64).optional(),
      }),
    )
    .output(runResultSchema),
  rehearse: adminProcedure("apps:write")
    .meta(
      agentTool({
        risk: "write",
        summary:
          "Try a draft on a throw-away copy of the shop, where it may change orders, stock and prices: steps run in order, each a function of the app (run) or a call to the shop (call, e.g. orders.cancel); events reach the draft. Answers each result, what would change and which events and messages would follow.",
      }),
    )
    .input(
      z.object({
        id: draftId,
        steps: z
          .array(
            z.union([
              z.strictObject({
                run: z.string().min(1).max(40),
                input: z.unknown().optional(),
                /** As this customer, like a visitor who is signed in. */
                customer: z.string().min(1).max(64).optional(),
              }),
              z.strictObject({
                /** A shop call as an app writes it, `orders.cancel`. */
                call: z.string().min(1).max(80),
                input: z.unknown().optional(),
              }),
            ]),
          )
          .min(1)
          .max(10),
      }),
    )
    .output(
      z.object({
        steps: z.array(runResultSchema.extend({ step: z.string() })),
        /** From the audit log of the copy; `after` only for those who may read the log. */
        changes: z.array(
          z.object({
            action: z.string(),
            entity: z.string().nullable(),
            after: z.string().nullable(),
          }),
        ),
        /** Events and messages that would follow; none of them leaves the copy. */
        started: z.array(z.object({ what: z.string(), times: z.number().int() })),
      }),
    ),
  look: adminProcedure("apps:write")
    .meta(
      agentTool({
        risk: "read",
        summary:
          "See the draft's page as text with its errors, shown in the admin's open chat; press clicks buttons by their text first; view: product or page:<path> for what visitors see.",
      }),
    )
    .input(
      z.object({
        id: draftId,
        press: z.array(z.string().min(1).max(60)).max(5).optional(),
        view: viewName,
      }),
    )
    .output(z.object({ shown: z.boolean(), text: z.string(), errors: z.array(z.string()) })),
  seen: adminProcedure("apps:write")
    .input(
      z.object({
        id: draftId,
        revision: z.number().int().min(0),
        text: z.string().max(20_000),
        errors: z.array(z.string().max(1000)).max(10),
      }),
    )
    .output(okSchema),
  rebase: adminProcedure("apps:write")
    .meta(
      agentTool({
        risk: "write",
        summary: "Move an outdated draft onto the live version; answers files both sides changed.",
      }),
    )
    .input(z.object({ id: draftId }))
    .output(z.object({ conflicts: z.array(z.string()) })),
  apply: adminProcedure("apps:write")
    .input(
      z.object({
        id: draftId,
        revision: z.number().int().min(0),
        /** Let orders through when the checkout rule gives no answer; otherwise they stop. */
        passOnFailure: z.boolean().optional(),
      }),
    )
    .output(z.object({ version: z.number().int() })),
  discard: adminProcedure("apps:write")
    .input(z.object({ id: draftId }))
    .output(okSchema),
}
