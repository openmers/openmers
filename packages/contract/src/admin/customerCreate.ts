import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"

// Admin manual customer create: profile only, no account, password, invite or marketing consent.

const optionalText = (max: number) => z.string().trim().max(max).optional()

export const adminCustomersCreate = adminProcedure("customers:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Create a customer in the current channel by e-mail and optional name and phone; no account, invite or marketing consent.",
    }),
  )
  .input(
    z.object({
      email: z.email().max(254),
      firstName: optionalText(100),
      lastName: optionalText(100),
      phone: optionalText(16),
    }),
  )
  .output(z.object({ ok: z.literal(true), id: z.string() }))
