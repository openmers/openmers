import { z } from "zod"
import { procedure } from "../shared/procedure"
import { customerEmailSchema, shopAddressInput } from "./account"
import { shopImage } from "./image"

// Shop cart (05-sepet §1-2): RPC only (POST), `no-store`. The cart comes from the signed `om_c`
// cookie (guest) or the `om_s` session; amounts are never stored, every response is recalculated.

const money = z.number().int()
const version = z.number().int().min(0).optional()
/** `false` answers `cart: null` at once, for a caller that asks for the cart afterwards anyway. */
const view = z.boolean().optional()
const publicId = z.string().min(1).max(64)
// Core checks the real limits (at most 10 fields, text up to 1000 code points after trimming); the
// string bound leaves room for surrogate pairs and stripped whitespace so a valid value never fails here.
const personalizationInput = z
  .record(z.string().max(64), z.union([z.string().max(4000), z.boolean()]).nullable())
  .refine((value) => Object.keys(value).length <= 10, { message: "at most 10 fields" })

export const shopCartView = z.object({
  cart: z
    .object({
      id: z.string(),
      version: z.number().int(),
      currency: z.string(),
      email: z.string().nullable(),
      couponCodes: z.array(z.string()),
      /** The promotions that make up `totals.discount`. A code of `couponCodes` that is not here saves nothing. */
      discounts: z.array(
        z.object({
          /** The name of one that applies by itself; `null` for a code. */
          name: z.string().nullable(),
          code: z.string().nullable(),
          amount: money,
        }),
      ),
      /** An order the shop prepared: it can be paid, but its items and prices cannot be changed. */
      prepared: z.boolean(),
      /** Set when the tip follows the cart as a share of it. */
      tipPercent: z.number().int().nullable(),
      shippingAddress: z.record(z.string(), z.unknown()).nullable(),
      /** `null` means the billing address is the same as the shipping address. */
      billingAddress: z.record(z.string(), z.unknown()).nullable(),
      shippingMethod: z.string().nullable(),
      lines: z.array(
        z.object({
          variant: z.string(),
          lineKey: z.string(),
          name: z.string(),
          sku: z.string(),
          /** Product page of the line; `null` once the product left the shop. */
          slug: z.string().nullable(),
          thumb: shopImage.nullable(),
          quantity: z.number().int(),
          /** Submitted personalization values; `null` when the line has none. */
          personalization: z.record(z.string(), z.unknown()).nullable(),
          /** Field key → short-lived signed link of an uploaded personalization image. */
          images: z.record(z.string(), z.string()),
          /** `false`: no price in this currency; checkout rejects the cart. */
          available: z.boolean(),
          /** Why an unavailable line could not be priced. */
          reason: z.enum(["NO_PRICE", "NOT_SELLABLE"]).nullable().optional(),
          unitPrice: money.nullable(),
          /** The price before a discount, for a reduced one. */
          unitPriceBefore: money.nullish(),
          amount: money.nullable(),
          discount: money.nullable(),
          tax: money.nullable(),
          gross: money.nullable(),
        }),
      ),
      shippingOptions: z.array(
        z.object({
          id: z.string(),
          name: z.string(),
          /** Delivery time, pickup instructions and the like. */
          description: z.string().nullable(),
          amount: money,
          /** First and last day it should arrive (YYYY-MM-DD), when the shop gives estimates. */
          delivery: z.object({ from: z.string(), to: z.string() }).nullish(),
        }),
      ),
      /** Places where the cart can be collected with only a name (`setPickup`). */
      pickup: z
        .array(
          z.object({
            method: z.string(),
            name: z.string(),
            address: z.string(),
            note: z.string().nullable(),
            amount: money,
            chosen: z.boolean(),
          }),
        )
        .optional(),
      /** Something in the cart has to be sent. */
      needsShipping: z.boolean(),
      /** Countries the cart can be sent to; `null` when there is no limit or nothing to ship. */
      deliveryCountries: z.array(z.string()).nullable(),
      paymentMethods: z.array(
        z.object({
          code: z.string(),
          name: z.string(),
          /** Added to the total when this method is chosen. */
          fee: z.number().int(),
        }),
      ),
      totals: z.object({
        /** `subtotal - discount + shipping + taxAdded + tip = gross`: these rows always add up. */
        subtotal: money,
        discount: money,
        /** Fee before any shipping discount, which is part of `discount`. */
        shipping: money,
        /** All tax in `gross`, whether the prices already include it or not. */
        tax: money,
        /** Tax charged on top of the prices; 0 where prices include it. */
        taxAdded: money,
        tip: money,
        net: money,
        gross: money,
      }),
    })
    .nullable(),
})

export const shopCart = {
  /** `cart: null` when there is none yet (nothing is created by reading). */
  get: procedure.output(shopCartView),
  /** After the shopper picks a market: the cart takes the request's currency if every line has a price. */
  followMarket: procedure.output(z.object({ ok: z.literal(true) })),
  addLine: procedure
    .input(
      z.object({
        variant: publicId,
        quantity: z.number().int().min(1).max(9999),
        personalization: personalizationInput.optional(),
        version,
        view,
      }),
    )
    .output(shopCartView),
  /**
   * Quick order: `sku,quantity` lines (at most 500 rows) added in one write; every row gets a
   * result. An unknown, hidden or other-channel sku is `not_found`; `rejected` carries the cart code.
   */
  addMany: procedure.input(z.object({ csv: z.string().max(100_000), version })).output(
    shopCartView.extend({
      results: z.array(
        z.object({
          sku: z.string(),
          quantity: z.number().int(),
          status: z.enum(["added", "not_found", "multiple_error", "rejected"]),
          code: z.string().optional(),
        }),
      ),
      errors: z.array(z.object({ line: z.number().int(), message: z.string() })),
    }),
  ),
  /** The same for variants by id, such as a cart someone shared. */
  addLines: procedure
    .input(
      z.object({
        lines: z
          .array(z.object({ variant: publicId, quantity: z.number().int().min(1).max(9999) }))
          .min(1)
          .max(50),
        version,
      }),
    )
    .output(
      shopCartView.extend({
        results: z.array(
          z.object({
            variant: z.string(),
            quantity: z.number().int(),
            status: z.enum(["added", "not_found", "multiple_error", "rejected"]),
            code: z.string().optional(),
          }),
        ),
      }),
    ),
  updateLine: procedure
    .input(
      z.object({
        variant: publicId,
        lineKey: z.string().max(128),
        quantity: z.number().int().min(1).max(9999),
        version,
        view,
      }),
    )
    .output(shopCartView),
  removeLine: procedure
    .input(z.object({ variant: publicId, lineKey: z.string().max(128), version, view }))
    .output(shopCartView),
  applyCoupon: procedure
    .input(
      z.object({
        code: z.string().trim().min(1).max(64),
        version,
        /** Starts a cart for a visitor without one, so that a shared link keeps its code. */
        create: z.boolean().optional(),
      }),
    )
    .output(shopCartView),
  removeCoupon: procedure
    .input(z.object({ code: z.string().trim().min(1).max(64), version }))
    .output(shopCartView),
  /** `null` clears the selection. */
  setShippingMethod: procedure
    .input(z.object({ method: publicId.nullable(), version }))
    .output(shopCartView),
  /** Something extra for the staff, where the shop offers it; `null` takes it back. */
  setTip: procedure
    .input(
      z.object({
        tip: z
          .union([
            z.object({ percent: z.number().int().min(1).max(100) }),
            z.object({ amount: z.number().int().min(1).max(100_000_000) }),
          ])
          .nullable(),
        version,
      }),
    )
    .output(shopCartView),
  /** The shopper collects the cart at one of `pickup`: no address of theirs is asked. */
  setPickup: procedure
    .input(
      z.object({
        method: publicId,
        email: customerEmailSchema,
        firstName: z.string().trim().min(1).max(100),
        lastName: z.string().trim().min(1).max(100),
        phone: z.string().trim().max(32).optional(),
        version,
      }),
    )
    .output(shopCartView),
  setAddress: procedure
    .input(
      z.object({
        shipping: shopAddressInput,
        billing: shopAddressInput.optional(),
        email: customerEmailSchema.optional(),
        version,
      }),
    )
    .output(shopCartView),
}
