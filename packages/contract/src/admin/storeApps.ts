import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"

// Small apps that live inside the shop: files written in a draft, tried there, and applied by a person.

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
  drafts: z.array(z.object({ id: z.string(), updatedAt: z.number().int() })),
})

const reviewSchema = z.object({
  id: z.string(),
  app: z.object({ key: z.string(), name: z.string() }),
  status: z.enum(["open", "applied", "discarded"]),
  /** Send it back with `apply`: only what was reviewed goes live. */
  revision: z.number().int(),
  liveVersion: z.number().int().nullable(),
  outdated: z.boolean(),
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
  /** Outside services its functions talk to; `ready`: the key it needs is saved for that host. */
  services: z.array(z.object({ host: z.string(), key: z.string().nullable(), ready: z.boolean() })),
  /** What it adds to the checkout; NULL for nothing. `passOnFailure` is the choice made for the live version. */
  checkout: z
    .object({
      fields: z.array(z.object({ label: z.string(), required: z.boolean() })),
      rule: z.string().nullable(),
      passOnFailure: z.boolean(),
    })
    .nullable(),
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
            "Open a draft of a new app (new key), of the live version, or with the files of an older version.",
        }),
      )
      .input(
        z.object({
          key: appKey,
          name: z.string().trim().min(1).max(60).optional(),
          version: z.number().int().min(1).optional(),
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
        z.object({ id: draftId, run: z.string().min(1).max(40), input: z.unknown().optional() }),
      )
      .output(runResultSchema),
    look: adminProcedure("apps:write")
      .meta(
        agentTool({
          risk: "read",
          summary:
            "See the draft's page as text with its errors, shown in the admin's open chat; press clicks buttons by their text first.",
        }),
      )
      .input(z.object({ id: draftId, press: z.array(z.string().min(1).max(60)).max(5).optional() }))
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
    .input(targetSchema)
    .output(
      z.object({
        name: z.string(),
        entry: z.string(),
        modules: z.record(z.string(), z.string()),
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
