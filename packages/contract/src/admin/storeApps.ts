import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"
import { catalogAppSchema } from "../shared/appCatalog"
import { appIconSchema } from "../shared/appIconSchema"
import {
  adminStoreAppDrafts,
  appKey,
  draftId,
  okSchema,
  runResultSchema,
  viewName,
} from "./storeAppsDrafts"
import { sourceSchema } from "./storeAppsReview"

export { STORE_APP_EXAMPLES } from "./storeAppsDrafts"

// Small apps that live inside the shop: files written in a draft, tried there, and applied by a person.

const appSchema = z.object({
  key: z.string(),
  name: z.string(),
  icon: appIconSchema,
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
  /** Where the live version came from; NULL for one written here or uploaded. */
  source: sourceSchema.nullable(),
  /** The draft that became the live version, for `drafts.review`. */
  liveDraft: z.string().nullable(),
  drafts: z.array(
    z.object({
      id: z.string(),
      updatedAt: z.number().int(),
      source: sourceSchema.nullable(),
    }),
  ),
})

/** The live app, or one of its drafts while it is being tried. */
const targetSchema = z.union([z.strictObject({ key: appKey }), z.strictObject({ draft: draftId })])

export const adminStoreApps = {
  /** `available`: whether this server can run them at all. */
  list: adminProcedure("apps:read")
    .meta(agentTool({ risk: "read", summary: "List the shop's own small apps and open drafts." }))
    .input(z.object({}))
    .output(z.object({ available: z.boolean(), items: z.array(appSchema) })),
  catalog: adminProcedure("apps:read")
    .meta(
      agentTool({
        risk: "read",
        summary: "List the apps of the app store: checked apps by others, ready to add.",
      }),
    )
    .input(z.object({}))
    .output(z.object({ items: z.array(catalogAppSchema) })),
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
    .output(
      z.object({
        items: z.array(
          z.object({
            key: z.string(),
            name: z.string(),
            icon: appIconSchema,
            /** The live version, to mark one nobody has opened yet. */
            version: z.number().int(),
          }),
        ),
      }),
    ),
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
  drafts: adminStoreAppDrafts,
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
        /** Function to run at once with the page's props; the page gets the answer as `loaded`. */
        load: z.string().nullable(),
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
