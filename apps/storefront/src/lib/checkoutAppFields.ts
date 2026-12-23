import type { ShopClient } from "./api"

export type CheckoutAppField = Awaited<
  ReturnType<ShopClient["checkout"]["fields"]>
>["items"][number]

// Fields the shop's own apps add to the order form. Their inputs are named by this prefix and the field's id.
const PREFIX = "app:"

export const appFieldName = (id: string) => `${PREFIX}${id}`

/** What the buyer filled in, by field id; empty ones are left out. */
export function readAppFields(formData: FormData): Record<string, string> {
  const fields: Record<string, string> = {}
  for (const [name, value] of formData) {
    if (!name.startsWith(PREFIX) || typeof value !== "string" || value.trim() === "") continue
    fields[name.slice(PREFIX.length)] = value.trim()
  }
  return fields
}

/** The order form as it was sent, to show it again when the order needs one more answer. */
export type KeptOrderForm = {
  paymentMethod: string
  note: string
  consents: string[]
  appFields: Record<string, string>
}

export function keepOrderForm(formData: FormData): KeptOrderForm {
  const text = (name: string) => {
    const value = formData.get(name)
    return typeof value === "string" ? value : ""
  }
  return {
    paymentMethod: text("paymentMethod"),
    note: text("note"),
    consents: formData.getAll("consents").map(String),
    appFields: readAppFields(formData),
  }
}
