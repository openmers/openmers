import { z } from "zod"

// What the checkout does with the offered shipping methods, and when a parcel should arrive.
// `core` checks the same rules again when they are saved.

const id = z.string().min(1).max(64)
const amount = z.number().int().min(0)
const days = z.number().int().min(0).max(120)

export const deliveryRuleSchema = z.object({
  id: id.describe("Any id of your own, unique in the list."),
  name: z.string().trim().min(1).max(200).describe("For the staff."),
  enabled: z.boolean(),
  action: z.enum(["hide", "rename", "first", "last"]),
  methods: z.array(id).min(1).max(100).describe("Shipping method ids it changes."),
  title: z.string().trim().min(1).max(200).optional().describe("The new name, for rename."),
  when: z
    .object({
      countries: z
        .array(z.string().regex(/^[A-Z]{2}$/))
        .max(250)
        .optional(),
      postalCodes: z.array(z.string().trim().min(1).max(20)).max(500).optional(),
      minOrder: amount.optional(),
      maxOrder: amount.optional(),
      collections: z.array(id).max(50).optional(),
    })
    .describe(
      'All given conditions must hold; {} is always. postalCodes takes "341*" for a beginning, minOrder and maxOrder are minor units of the default currency, collections holds when the cart has an item of one of them.',
    ),
})

export const deliveryEstimatesSchema = z.object({
  enabled: z.boolean(),
  handlingDays: days.describe("Working days until a parcel leaves."),
  cutoffHour: z.number().int().min(1).max(24).describe("Later orders count as the next day's."),
  workDays: z.array(z.number().int().min(1).max(7)).min(1).max(7).describe("1 = Monday."),
  transit: z
    .record(id, z.object({ min: days, max: days }))
    .describe("Shipping method id to its working days on the way; one left out shows no date."),
})
