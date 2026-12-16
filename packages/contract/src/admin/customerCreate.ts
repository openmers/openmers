import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"

// Admin manual customer create: profile only, no account, password, invite or marketing consent.

const optionalText = (max: number) => z.string().trim().max(max).optional()

// Loose international phone shape: optional, blank means absent, plus/digits/separators only.
const optionalPhone = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value === "" ? undefined : value))
  .pipe(
    z
      .string()
      .regex(/^\+?[0-9 ()-]{7,20}$/, "Enter a valid phone number.")
      .optional(),
  )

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
      phone: optionalPhone,
    }),
  )
  .output(z.object({ ok: z.literal(true), id: z.string() }))
