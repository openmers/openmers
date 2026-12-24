/** Where a value comes from, so an editor can be sent to the right settings screen. */
export type VariableSource = "store" | "channel" | "returns" | "shipping"

type ShopVariable = { label: string; source: VariableSource | null; optional?: true }

/** `{{name}}` in a page is filled with what the shop's settings say when somebody reads it. */
export const SHOP_VARIABLES = {
  seller: { label: "Company name", source: "store" },
  shop_name: { label: "Store name", source: "channel" },
  address: { label: "Store address", source: "store" },
  email: { label: "Contact e-mail", source: "store" },
  phone: { label: "Store phone", source: "store", optional: true },
  tax_id: { label: "Tax and register numbers", source: "store", optional: true },
  days: { label: "Return window in days", source: "returns" },
  return_steps: { label: "How to ask for a return", source: "returns" },
  return_fees: { label: "Return fees", source: "returns", optional: true },
  shipping_countries: { label: "Delivery countries", source: "shipping", optional: true },
  today: { label: "Today's date", source: null },
} as const satisfies Record<string, ShopVariable>

/** Known only once there is an order: the copy sent with the order e-mail carries the real values. */
export const ORDER_VARIABLES = {
  order_number: "Order number",
  order_date: "Order date",
  order_items: "Ordered products",
  order_total: "Order total",
  shipping_fee: "Delivery cost",
  payment_method: "Payment method",
  buyer_name: "Customer name",
  buyer_email: "Customer e-mail",
  buyer_phone: "Customer phone",
  buyer_tax_id: "Customer ID or tax number",
  billing_address: "Billing address",
  shipping_address: "Delivery address",
} as const

export type ShopVariableName = keyof typeof SHOP_VARIABLES
export type OrderVariableName = keyof typeof ORDER_VARIABLES

/** `null` = nothing is set for it. */
export type ShopValues = Record<ShopVariableName, string | null>
export type OrderValues = Record<OrderVariableName, string | null>
