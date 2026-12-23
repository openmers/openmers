import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"
import { reviewSchema } from "./storeAppsReview"

// Small apps that live inside the shop: files written in a draft, tried there, and applied by a person.

export const STORE_APP_EXAMPLES = ["appointments", "loyalty-points"] as const

const appKey = z.string().min(1).max(40)
const draftId = z.string().min(1).max(64)
const fileName = z.string().min(1).max(100)
const okSchema = z.object({ ok: z.literal(true) })

const appSchema = z.object({
  key: z.string(),
  name: z.string(),
  description: z.string(),
  enabled: z.boolean(),
  /** NULL while the app is only a draft. */
  currentVersion: z.number().int().nullable(),
  permissions: z.array(z.string()),
  hasPage: z.boolean(),
  /** `stopped`: it failed too often, events and schedules no longer start it until someone resumes it. */
  health: z.object({
    state: z.enum(["ok", "failing", "stopped"]),
    error: z.string().nullable(),
    unused: z.boolean(),
  }),
  drafts: z.array(z.object({ id: z.string(), updatedAt: z.number().int() })),
})

const runResultSchema = z.object({
  ok: z.boolean(),
  output: z.unknown(),
  error: z.string().nullable(),
  message: z.string().nullable(),
  logs: z.array(z.string()),
})

/** The live app, or one of its drafts while it is being tried. */
const targetSchema = z.union([z.strictObject({ key: appKey }), z.strictObject({ draft: draftId })])

/** A view in the shop: `product`, or `page:` and its path. Without one the admin page is meant. */
const viewName = z.string().min(1).max(80).optional()

export const adminStoreApps = {
  /** `available`: whether this server can run them at all. */
  list: adminProcedure("apps:read")
    .meta(agentTool({ risk: "read", summary: "List the shop's own small apps and open drafts." }))
    .input(z.object({}))
    .output(z.object({ available: z.boolean(), items: z.array(appSchema) })),
  guide: {
    get: adminProcedure("apps:read")
      .meta(
        agentTool({
          risk: "read",
          summary:
            "Read this first when the admin wants something the shop does not do yet: what is built in, and how to write a small app.",
        }),
      )
      .input(z.object({}))
      .output(z.object({ text: z.string() })),
  },
  /** Live apps with a page that the signed-in admin may open. */
  menu: adminProcedure("session")
    .input(z.object({}))
    .output(z.object({ items: z.array(z.object({ key: z.string(), name: z.string() })) })),
  versions: adminProcedure("apps:read")
    .meta(agentTool({ risk: "read", summary: "List the versions of one of the shop's own apps." }))
    .input(z.object({ key: appKey }))
    .output(
      z.object({
        items: z.array(z.object({ number: z.number().int(), createdAt: z.number().int() })),
      }),
    ),
  check: adminProcedure("apps:write")
    .meta(
      agentTool({
        risk: "read",
        summary:
          "Check a live app of the shop now: its code against this version of the shop, and its own health function.",
      }),
    )
    .input(z.object({ key: appKey }))
    .output(z.object({ problems: z.array(z.string()) })),
  setEnabled: adminProcedure("apps:write")
    .meta(
      agentTool({
        risk: "destructive",
        summary: "Pause one of the shop's own apps, or let it run again; its data stays.",
      }),
    )
    .input(z.object({ key: appKey, enabled: z.boolean() }))
    .output(okSchema),
  drafts: {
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
          summary:
            "Move an outdated draft onto the live version; answers files both sides changed.",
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
  },
  /** The app's page as plain scripts, for the closed frame it is shown in. */
  page: adminProcedure("session")
    .input(z.object({ target: targetSchema, view: viewName }))
    .output(
      z.object({
        name: z.string(),
        entry: z.string(),
        modules: z.record(z.string(), z.string()),
        /** Whether it may put images into the media library; a draft never does. */
        uploads: z.boolean(),
        /** Of the draft; NULL for the live app. */
        revision: z.number().int().nullable(),
      }),
    ),
  run: adminProcedure("session")
    .input(
      z.object({
        target: targetSchema,
        run: z.string().min(1).max(40),
        input: z.unknown().optional(),
      }),
    )
    .output(runResultSchema),
}
