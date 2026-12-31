import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"
import { OFFER_KINDS, OFFER_STATUSES, offerAudience } from "../shared/offers"

// Sales tools: what the shop shows to sell more, such as an announcement banner. One record per tool;
// `kind` says what it is and `config` what it can be set to.

const id = z.string().min(1).max(64)
const ref = z.object({ publicId: id })
const time = z.number().int().min(0).nullable()
const kind = z.enum(OFFER_KINDS)

const config = z
  .record(z.string().min(1).max(60), z.unknown())
  .describe("Settings of its kind; offers_kinds lists them. Leave out what stays as it is.")

const fields = {
  name: z.string().trim().min(1).max(200).describe("Only the shop's staff see it."),
  startsAt: time.describe("Epoch ms; null = as soon as it is published."),
  endsAt: time.describe("Epoch ms; null = until it is paused."),
  config,
  audience: offerAudience.partial().describe("Who sees it and where. Leave out what stays."),
}

const stats = z.object({
  views: z.number().int(),
  clicks: z.number().int(),
  closes: z.number().int(),
  /** E-mail addresses left in a pop-up. */
  signups: z.number().int(),
  /** Of a tool that offers products after the order: what buyers said to each. */
  answers: z.array(z.object({ accepted: z.number().int(), declined: z.number().int() })).optional(),
})

export const offerSchema = z.object({
  publicId: z.string(),
  kind,
  name: z.string(),
  status: z.enum(OFFER_STATUSES),
  startsAt: time,
  endsAt: time,
  config: z.record(z.string(), z.unknown()),
  audience: offerAudience,
  /** Of the last 30 days. */
  stats,
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
})

export const adminOffers = {
  kinds: adminProcedure("promotions:read")
    .meta(
      agentTool({
        risk: "read",
        summary:
          "The kinds of sales tools the shop has, such as an announcement banner, with every setting of each and ready ones to start from. Read it before creating or changing one.",
      }),
    )
    .input(z.object({ kind: kind.optional() }))
    .output(
      z.object({
        items: z.array(
          z.object({
            kind,
            settings: z.record(z.string(), z.unknown()),
            /** Ready configs to start from, in the shop's language. */
            templates: z.array(
              z.object({
                id: z.string(),
                name: z.string(),
                /** What it does, in a sentence. */
                hint: z.string(),
                config: z.record(z.string(), z.unknown()),
              }),
            ),
          }),
        ),
      }),
    ),
  list: adminProcedure("promotions:read")
    .meta(agentTool({ risk: "read", summary: "List the shop's sales tools, newest first." }))
    .input(z.object({ kind: kind.optional() }))
    .output(z.object({ items: z.array(offerSchema) })),
  get: adminProcedure("promotions:read")
    .meta(agentTool({ risk: "read", summary: "Read one sales tool with its settings." }))
    .input(ref)
    .output(offerSchema),
  create: adminProcedure("promotions:write")
    .meta(
      agentTool({
        risk: "write",
        summary:
          "Create a sales tool as a draft; visitors see nothing before it is published. Then open /offers/<kind>/<publicId> with admin_open: the admin sees it there in their shop.",
      }),
    )
    .input(
      z.object({
        kind,
        name: fields.name,
        startsAt: fields.startsAt.optional(),
        endsAt: fields.endsAt.optional(),
        config: config.optional(),
        audience: fields.audience.optional(),
      }),
    )
    .output(offerSchema),
  update: adminProcedure("promotions:write")
    .meta(
      agentTool({
        risk: "write",
        summary:
          "Change a sales tool; send only the settings that change. A live one changes in the shop at once.",
      }),
    )
    .input(ref.extend(z.object(fields).partial().shape))
    .output(offerSchema),
  publish: adminProcedure("promotions:write")
    .meta(
      agentTool({
        risk: "destructive",
        summary: "Put a sales tool live in the shop, at its start if it has one.",
      }),
    )
    .input(ref)
    .output(offerSchema),
  pause: adminProcedure("promotions:write")
    .meta(agentTool({ risk: "write", summary: "Take a sales tool out of the shop; it is kept." }))
    .input(ref)
    .output(offerSchema),
  duplicate: adminProcedure("promotions:write")
    .meta(agentTool({ risk: "write", summary: "Copy a sales tool as a new draft." }))
    .input(ref)
    .output(offerSchema),
  delete: adminProcedure("promotions:write")
    .meta(agentTool({ risk: "destructive", summary: "Delete a sales tool and its counts." }))
    .input(ref)
    .output(z.object({ ok: z.literal(true) })),
}
