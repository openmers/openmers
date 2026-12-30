import { z } from "zod"
import { procedure } from "../shared/procedure"
import { customerEmailSchema } from "./account"
import { shopCartView } from "./cart"
import { approvalNote } from "./companyApprovals"
import { orderRefSchema } from "./orders"

// Checkout (05-sepet §3, §5-6): `reserve` needs an `Idempotency-Key` header (same key + same body
// returns the same reservation); `return` is the payment return page (provider truth → settle).

/** Consent code for the channel's terms page; required when that page is published. */
export const TERMS_CONSENT = "terms"

/** `data` of the error when an app's field or rule stops the order; `message` is the app's own text. */
export type CheckoutRefusal = { refused: { field: string | null; message: string | null } }

const name = z.string().trim().max(100).optional()

const okOutput = z.object({ ok: z.literal(true) })

export const shopCheckout = {
  reserve: procedure
    .input(
      z.object({
        paymentMethod: z.string().min(1).max(64),
        /** Required without a session: the guest customer record is found or created by it. */
        email: customerEmailSchema.optional(),
        firstName: name,
        lastName: name,
        /** Consent checkbox codes (e.g. personalized-goods return notice). */
        consents: z.array(z.string().min(1).max(64)).max(20).optional(),
        /** Optional plain-text note from the customer, copied to a customer-visible order note. */
        note: z.string().trim().max(5000).optional(),
        /** Public id of one of the customer's companies; required when the customer has 2+ memberships. */
        company: z.string().min(1).max(64).optional(),
        version: z.number().int().min(0).optional(),
        /** Gross total (minor units) the customer was shown; a differently priced cart → CART_CHANGED. */
        total: z.number().int().min(0).optional(),
        /** Code from the SMS; some cash on delivery methods ask for it. */
        phoneCode: z.string().trim().max(20).optional(),
        /** Answers to `fields` by id; a refusal names the field in `data.refused`. */
        appFields: z
          .record(z.string().max(100), z.string().max(1000))
          .refine((fields) => Object.keys(fields).length <= 100, "too many fields")
          .optional(),
        /** Apply the signed-in customer's store credit to this order. */
        useStoreCredit: z.boolean().optional(),
      }),
    )
    .output(
      z.object({
        reservation: z.string(),
        expiresAt: z.number().int(),
        next: z.discriminatedUnion("kind", [
          z.object({ kind: z.literal("redirect"), url: z.string() }),
          z.object({
            kind: z.literal("pending"),
            instructions: z.record(z.string(), z.unknown()),
            /** The buyer gets the instructions by e-mail too; `false` in a shop without a mail provider. */
            emailed: z.boolean(),
          }),
          /** Placed on confirmation (cash on delivery). */
          z.object({ kind: z.literal("placed") }),
        ]),
        order: orderRefSchema.nullable(),
        /** Guest order link token (`otk_…`), only without a session. */
        guestToken: z.string().nullable(),
      }),
    ),
  /** Fields the shop's own apps add to the order form; send them back in `reserve` as `appFields`. */
  fields: procedure.output(
    z.object({
      items: z.array(
        z.object({
          id: z.string(),
          label: z.string(),
          type: z.enum(["text", "checkbox", "choice", "hidden"]),
          required: z.boolean(),
          /** Where to ask: beside the e-mail address, at the end of the address, or with the payment. */
          place: z.enum(["contact", "address", "payment"]),
          options: z.array(z.object({ value: z.string(), label: z.string() })),
        }),
      ),
      /** The shop has a bot, so the consent `order_telegram` brings the order messages there too. */
      telegram: z.boolean(),
    }),
  ),
  /**
   * The caller's cart priced for the company the order would be for (that company's price list);
   * `company` may be left out with a single membership. `approval` says whether an approver of the
   * company has to agree first: ask with `requestApproval`.
   */
  cart: procedure
    .input(z.object({ company: z.string().min(1).max(64).optional() }))
    .output(shopCartView.extend({ approval: z.enum(["none", "needed", "approved"]) })),
  /** Puts the cart aside until an approver of the company answers (`shop.account.company.approvals`). */
  requestApproval: procedure
    .input(z.object({ company: z.string().min(1).max(64).optional(), note: approvalNote }))
    .output(okOutput),
  return: procedure
    .input(
      z.object({
        reservation: z.string().min(1).max(64),
        /** Provider reference from the return URL; defaults to the reservation id. */
        reference: z.string().min(1).max(200).optional(),
      }),
    )
    .output(
      z.object({
        status: z.enum(["placed", "pending", "failed"]),
        order: orderRefSchema.nullable(),
        guestToken: z.string().nullable(),
        /** Language the buyer checked out in; the provider returns to one fixed address. */
        lang: z.string().nullable(),
      }),
    ),
  /**
   * Mobile → WebView session transfer (08-kimlik-dogrulama §5). `issue` needs the signed cart
   * cookie of a customer's cart; `redeem` is single use and unknown/expired/used codes look alike.
   */
  handoff: {
    issue: procedure.output(z.object({ code: z.string(), expiresAt: z.number().int() })),
    redeem: procedure.input(z.object({ code: z.string().min(1).max(2048) })).output(okOutput),
  },
}
