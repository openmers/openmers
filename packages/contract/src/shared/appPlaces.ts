/** Pages of the shop where an app can show a part of its own, in the order a visitor meets them. */
export const APP_PLACES = [
  "home",
  "collection",
  "product",
  "cart",
  "checkout",
  "checkoutSummary",
  "order",
  "footer",
] as const
export type AppPlace = (typeof APP_PLACES)[number]
export const isAppPlace = (name: string): name is AppPlace =>
  (APP_PLACES as readonly string[]).includes(name)
