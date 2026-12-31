import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"
import { cursorInputSchema, pageSchema } from "../shared/pagination"
import {
  adminPromotionsCodes,
  adminPromotionsCreateCodes,
  adminPromotionsDeleteCodes,
} from "./promotionCodes"

// Admin promotions surface (roadmap stage 2, 14.11): full write + list/get CRUD and per-channel
// assignment. Condition/action codes are validated against the operation registries in `core`.

const publicIdSchema = z.string().min(1).max(64)
const timestamp = z.number().int().min(0).nullish()
/** The codes and arguments of the registries in `core`, for callers that cannot see the admin form. */
const RULES =
  "Condition codes: minAmount {amount, productIds?, variantIds?, collectionIds?} (counts only the products named, else the whole cart), containsProducts {productIds?, variantIds?, collectionIds?, minQuantity?}, customerGroup {groupIds}, company {companyIds}, personalized {required}, firstOrder {}, customers {customerIds}, shipsTo {countries: two-letter codes}. " +
  "Action codes: linePercent {bp, productIds?, variantIds?, collectionIds?} (percent off products, all when none is named), lineAmount {amount, productIds?, variantIds?, collectionIds?, oncePerOrder?} (off each unit, or once per order), orderAmount {amount}, shippingPercent {bp, maxFee?} (bp 10000 = free shipping; not when it costs more than maxFee), buyXGetY {buyQuantity | buyAmount, buyProductIds?, buyVariantIds?, buyCollectionIds?, getQuantity, getProductIds?, getVariantIds?, getCollectionIds?, bp | amount, maxUses?} (bp 10000 = free; amount off each unit got; maxUses per order). " +
  "tieredPrice {tiers: [{quantity, bp | amount | price | free}], per: product | all, productIds?, variantIds?, collectionIds?, exceptProductIds?, maxUnits?} (the more units, the better: amount off each, price for quantity units together, free = that many cheapest units; maxUnits = with bp or amount, only so many units), productSet {setProductIds, setQuantities, bp | amount | price} (products bought together). " +
  "bp is basis points (10% = 1000); amount is in minor units."
const ruleSchema = z.object({
  code: z.string().trim().min(1).max(100).describe(RULES),
  args: z
    .record(z.string(), z.unknown())
    .optional()
    .describe(
      "Rule arguments. productIds, variantIds, collectionIds, groupIds, companyIds, customerIds and the buy…/get… ones are lists of public ids.",
    ),
})

const promotionPatchSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  startsAt: timestamp,
  endsAt: timestamp,
  enabled: z.boolean().optional(),
  priority: z
    .number()
    .int()
    .optional()
    .describe(
      "Higher goes first. Of those with the same priority that do not go together, the buyer gets the ones that save the most.",
    ),
  couponCode: z
    .string()
    .trim()
    .max(100)
    .nullish()
    .describe(
      "Null: applies by itself, and buyers see `name` in the cart. The page /discount/<code> of the shop puts a code in the cart of whoever opens it, `?redirect=/path` says where they land.",
    ),
  usageLimit: z.number().int().min(0).nullish(),
  perCustomerLimit: z.number().int().min(0).nullish(),
  conditions: z.array(ruleSchema).max(50).optional(),
  actions: z.array(ruleSchema).max(50).optional(),
  stackable: z.boolean().optional(),
  combinesWith: z
    .array(z.enum(["product", "order", "shipping"]))
    .max(3)
    .nullish()
    .describe(
      "Kinds of discounts it goes together with; both promotions have to allow it. Null: `stackable` decides.",
    ),
  applyToContract: z.boolean().optional(),
  tags: z
    .array(z.string().trim().min(1).max(100))
    .max(50)
    .optional()
    .describe("The shop's own labels; buyers never see them."),
})

/** Input of `admin.promotions.create`; exported so clients validate forms with the same rules. */
export const promotionCreateInputSchema = promotionPatchSchema.extend({
  publicId: publicIdSchema.optional(),
  name: z.string().trim().min(1).max(200),
  uniqueCodes: z
    .boolean()
    .optional()
    .describe("Works only with one-time codes, which `createCodes` adds afterwards."),
})

/** Input of `admin.promotions.update`; the patch is conditional on `version`. */
export const promotionUpdateInputSchema = z.object({
  publicId: publicIdSchema,
  version: z.number().int().min(0),
  patch: promotionPatchSchema,
})

export const promotionSetChannelsInputSchema = z.object({
  publicId: publicIdSchema,
  channelIds: z.array(publicIdSchema).max(100),
})

const promotionBaseSchema = z.object({
  publicId: z.string(),
  name: z.string(),
  version: z.number().int(),
  startsAt: z.number().int().nullable(),
  endsAt: z.number().int().nullable(),
  enabled: z.boolean(),
  priority: z.number().int(),
  couponCode: z.string().nullable(),
  /** Has one-time codes; without a code it does not apply. */
  uniqueCodes: z.boolean(),
  usageLimit: z.number().int().nullable(),
  perCustomerLimit: z.number().int().nullable(),
  used: z.number().int(),
  stackable: z.boolean(),
  combinesWith: z.array(z.enum(["product", "order", "shipping"])).nullable(),
  applyToContract: z.boolean(),
  tags: z.array(z.string()),
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
})

const storedRuleSchema = z.object({
  code: z.string(),
  args: z.record(z.string(), z.unknown()),
})

const promotionDetailSchema = promotionBaseSchema.extend({
  conditions: z.array(storedRuleSchema),
  actions: z.array(storedRuleSchema),
  channelIds: z.array(z.string()),
})

const writeResultSchema = z.object({
  ok: z.literal(true),
  publicId: z.string(),
  version: z.number().int(),
})

/** `admin.promotions.list`: cursor-paginated promotions linked to the request channel or to none. */
export const adminPromotionsList = adminProcedure("promotions:read")
  .meta(
    agentTool({
      risk: "read",
      summary:
        "List promotions of the current channel and promotions with no channel; filter by text in the name, coupon code or tags.",
    }),
  )
  .input(
    cursorInputSchema.extend({
      enabled: z.boolean().optional(),
      q: z.string().trim().max(100).optional(),
    }),
  )
  .output(
    pageSchema(
      promotionBaseSchema.extend({
        actionCodes: z.array(z.string()),
        conditionCodes: z.array(z.string()),
        /** What it takes the money off; a percentage off every product counts as the order. */
        discountClasses: z.array(z.enum(["product", "order", "shipping"])),
      }),
    ),
  )

/** `admin.promotions.get`: one promotion with conditions, actions and channel ids. */
export const adminPromotionsGet = adminProcedure("promotions:read")
  .meta(agentTool({ risk: "read", summary: "Read one promotion with its rules and channels." }))
  .input(z.object({ publicId: publicIdSchema }))
  .output(
    promotionDetailSchema.extend({
      offer: z
        .object({ publicId: z.string(), kind: z.string(), name: z.string() })
        .nullable()
        .optional()
        .describe("The sales tool that sets this promotion; change it there, not here."),
    }),
  )

/** `admin.promotions.create`: linked to the caller's channel by default. */
export const adminPromotionsCreate = adminProcedure("promotions:write")
  .meta(agentTool({ risk: "write", summary: "Create a promotion; the agent creates it disabled." }))
  .input(promotionCreateInputSchema)
  .output(writeResultSchema)

/** `admin.promotions.update`: conditional on `version`; 409 `CONFLICT` on conflict. */
export const adminPromotionsUpdate = adminProcedure("promotions:write")
  .meta(agentTool({ risk: "write", summary: "Update a promotion's rules, dates or limits." }))
  .input(promotionUpdateInputSchema)
  .output(writeResultSchema)

/** `admin.promotions.duplicate`: disabled copy with a free coupon code; usage is not copied. */
export const adminPromotionsDuplicate = adminProcedure("promotions:write")
  .meta(
    agentTool({
      risk: "write",
      summary: "Copy a promotion as a new disabled one with a unique coupon code; usage is reset.",
    }),
  )
  .input(z.object({ publicId: publicIdSchema }))
  .output(writeResultSchema)

/** `admin.promotions.delete`: refuses a promotion that has usage or order-adjustment references. */
export const adminPromotionsDelete = adminProcedure("promotions:write")
  .meta(
    agentTool({
      risk: "destructive",
      summary: "Delete an unused promotion; used promotions must be disabled instead.",
    }),
  )
  .input(z.object({ publicId: publicIdSchema }))
  .output(z.object({ ok: z.literal(true), publicId: z.string() }))

/** `admin.promotions.setChannels`: replaces the whole set; an empty list means it runs nowhere. */
export const adminPromotionsSetChannels = adminProcedure("promotions:write")
  .meta(
    agentTool({
      risk: "destructive",
      name: "promotions_set_channels",
      summary: "Replace a promotion's channel assignment; an empty list disables it everywhere.",
    }),
  )
  .input(promotionSetChannelsInputSchema)
  .output(z.object({ ok: z.literal(true), publicId: z.string(), channelIds: z.array(z.string()) }))

export const adminPromotions = {
  list: adminPromotionsList,
  get: adminPromotionsGet,
  create: adminPromotionsCreate,
  update: adminPromotionsUpdate,
  duplicate: adminPromotionsDuplicate,
  delete: adminPromotionsDelete,
  setChannels: adminPromotionsSetChannels,
  codes: adminPromotionsCodes,
  createCodes: adminPromotionsCreateCodes,
  deleteCodes: adminPromotionsDeleteCodes,
}
