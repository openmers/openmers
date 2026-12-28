import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"

// Launches: promotions, price lists and theme settings that go live together, and end together.
// What a launch holds also needs the permission to write it (`prices:write`, `themes:write`).

const id = z.string().min(1).max(64)
const ref = z.object({ publicId: id })
const time = z.number().int().min(0).nullable()
const named = z.array(z.object({ publicId: z.string(), name: z.string().nullable() }))

const fields = {
  name: z.string().trim().min(1).max(200),
  startsAt: time.describe("Epoch ms; null = as soon as it is scheduled."),
  endsAt: time.describe("Epoch ms; everything is taken back then. null = the changes stay."),
  promotions: z.array(id).max(50).describe("Public ids of promotions that run during it."),
  priceLists: z
    .array(id)
    .max(50)
    .describe("Public ids of sale or contract price lists that hold during it; no base lists."),
  theme: z
    .record(z.string().min(1).max(100), z.unknown())
    .describe(
      "Theme settings that change, by the names themes_changeSettings has, e.g. primaryColor; leave the others out.",
    ),
}

export const launchSchema = z.object({
  publicId: z.string(),
  name: z.string(),
  status: z.enum(["draft", "scheduled", "active", "ended"]),
  startsAt: time,
  endsAt: time,
  /** `name` null: deleted since. */
  promotions: named,
  priceLists: named,
  theme: z.record(z.string(), z.unknown()),
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
})

export const adminLaunches = {
  list: adminProcedure("promotions:read")
    .meta(
      agentTool({
        risk: "read",
        summary:
          "List launches: promotions, price lists and theme settings that start and end together.",
      }),
    )
    .input(z.object({}))
    .output(z.object({ items: z.array(launchSchema) })),
  get: adminProcedure("promotions:read")
    .meta(agentTool({ risk: "read", summary: "Read one launch." }))
    .input(ref)
    .output(launchSchema),
  create: adminProcedure("promotions:write")
    .meta(
      agentTool({
        risk: "write",
        summary: "Prepare a launch as a draft; nothing goes live before it is scheduled.",
      }),
    )
    .input(z.object(fields))
    .output(launchSchema),
  update: adminProcedure("promotions:write")
    .meta(
      agentTool({
        risk: "destructive",
        summary:
          "Change a launch. A scheduled one stays scheduled with the change; without a start it goes live at once. A live one only takes name and endsAt.",
      }),
    )
    .input(ref.extend(z.object(fields).partial().shape))
    .output(launchSchema),
  schedule: adminProcedure("promotions:write")
    .meta(
      agentTool({
        risk: "destructive",
        summary:
          "Schedule a draft launch: its promotions and price lists get its dates and go live at its start (at once without one).",
      }),
    )
    .input(ref)
    .output(launchSchema),
  unschedule: adminProcedure("promotions:write")
    .meta(
      agentTool({
        risk: "write",
        summary:
          "Turn a launch that has not started back into a draft; its promotions and price lists stay off.",
      }),
    )
    .input(ref)
    .output(launchSchema),
  end: adminProcedure("promotions:write")
    .meta(
      agentTool({
        risk: "destructive",
        summary: "End an active launch now and take its changes back, or keep them for good.",
      }),
    )
    .input(ref.extend({ keep: z.boolean().describe("true = the changes stay for good.") }))
    .output(launchSchema),
  delete: adminProcedure("promotions:write")
    .meta(agentTool({ risk: "destructive", summary: "Delete a draft or past launch." }))
    .input(ref)
    .output(z.object({ ok: z.literal(true) })),
}
