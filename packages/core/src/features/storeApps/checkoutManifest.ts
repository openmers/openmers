import { z } from "zod"

/** One text for every language, or one per language code. */
export const localText = z.union([
  z.string().trim().min(1).max(200),
  z
    .record(z.string().regex(/^[a-z]{2,3}(-[A-Za-z]{2,4})?$/), z.string().trim().min(1).max(200))
    .refine((texts) => Object.keys(texts).length > 0, "needs a text"),
])

export const MAX_FIELD_LENGTH = 200

/** Where a field is asked: beside the e-mail address, at the end of the address, or with the payment. */
export const CHECKOUT_FIELD_PLACES = ["contact", "address", "payment"] as const

/** What an app adds to the checkout: fields the buyer fills in, and a rule that may refuse the order. */
export const checkoutSchema = z.strictObject({
  fields: z
    .array(
      z
        .strictObject({
          key: z.string().regex(/^[a-zA-Z][a-zA-Z0-9_-]{0,39}$/, "use letters, digits, - and _"),
          label: localText,
          /** `hidden` is filled by the app's own view in the shop (`shop.answer`). */
          type: z.enum(["text", "checkbox", "choice", "hidden"]).default("text"),
          required: z.boolean().default(false),
          place: z.enum(CHECKOUT_FIELD_PLACES).default("payment"),
          options: z
            .array(z.strictObject({ value: z.string().min(1).max(60), label: localText }))
            .max(30)
            .default([]),
        })
        .refine((field) => (field.type === "choice") === field.options.length > 0, {
          message: "a choice needs options, and only a choice has them",
        })
        .refine((field) => field.type !== "hidden" || field.place === "payment", {
          message: "a hidden field is not seen, so it has no place",
        })
        .refine((field) => field.type !== "hidden" || !field.required, {
          message: "nobody can fill in a hidden field; let the rule ask for it",
        }),
    )
    .max(10)
    .refine((fields) => new Set(fields.map(({ key }) => key)).size === fields.length, {
      message: "two fields have the same key",
    })
    .default([]),
  /** Function asked right before the order is placed. */
  rule: z.string().optional(),
})

export type LocalText = z.infer<typeof localText>
export type CheckoutField = z.infer<typeof checkoutSchema>["fields"][number]

/** The text for a language, else for the shop's own, else any. */
export function textIn(value: LocalText, langs: readonly string[]): string {
  if (typeof value === "string") return value
  for (const lang of langs) {
    const found = value[lang] ?? value[lang.split("-")[0] ?? lang]
    if (found) return found
  }
  return Object.values(value)[0] ?? ""
}
