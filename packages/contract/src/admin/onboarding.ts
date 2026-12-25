import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"

// First-run store checklist; kept in sync with `SETUP_STEP_KEYS` in `@openmers/core` (the core package
// does not depend on the contract, so the key list is declared on both sides).
export const SETUP_CHECKLIST_KEYS = [
  "payment_method",
  "shipping_method",
  "product",
  "tax",
  "price_list",
  "domain",
  "email",
] as const

const setupStepKeySchema = z.enum(SETUP_CHECKLIST_KEYS)

/** `admin.onboarding.checklist`: which first-run steps are done for the active channel (`settings:read`). */
export const adminOnboardingChecklist = adminProcedure("settings:read")
  .meta(
    agentTool({
      risk: "read",
      summary: "Read the store setup checklist for the active channel.",
    }),
  )
  .output(
    z.object({
      steps: z.array(z.object({ key: setupStepKeySchema, done: z.boolean() })),
      pending: z.array(z.string()),
    }),
  )

/** `admin.onboarding.goals`: ways to grow the shop and which of their tasks it already did. */
export const adminOnboardingGoals = adminProcedure("settings:read")
  .meta(
    agentTool({
      risk: "read",
      summary:
        "Read ways to grow the shop (more buyers, more countries, returning customers) and which of their tasks are done.",
    }),
  )
  .output(
    z.object({
      goals: z.array(
        z.object({
          key: z.enum(["conversion", "abroad", "returning"]),
          tasks: z.array(
            z.object({
              key: z.enum([
                "promotion",
                "cart_reminder",
                "welcome_mail",
                "language",
                "market",
                "currency",
                "group",
                "campaign",
                "win_back_mail",
              ]),
              done: z.boolean(),
            }),
          ),
        }),
      ),
    }),
  )

export const adminOnboarding = {
  checklist: adminOnboardingChecklist,
  goals: adminOnboardingGoals,
}
