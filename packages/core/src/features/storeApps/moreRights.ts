import type { StoreAppManifest } from "./manifest"

/** Everything a version may do that someone had to agree to. */
function rightsIn({ permissions, services, buyers, checkout, sms, storefront }: StoreAppManifest) {
  return [
    ...permissions,
    ...services.map(({ host, key }) => `sends data to ${host}${key ? ` with ${key}` : ""}`),
    ...(buyers.orderInfo ? ["writes lines on orders"] : []),
    ...(buyers.mail ? ["sends e-mail to buyers"] : []),
    ...(buyers.credit ? ["gives store credit"] : []),
    ...(checkout?.rule ? ["may refuse orders"] : []),
    ...(sms ? ["sends the shop's text messages"] : []),
    ...(storefront?.cart ? ["sees the cart"] : []),
  ]
}

/**
 * What `now` may do that `before` could not. A new version without any goes live by itself, as whoever let the app in
 * agreed to all it does; with one, a person decides.
 */
export function moreRights(before: StoreAppManifest, now: StoreAppManifest): string[] {
  const had = new Set(rightsIn(before))
  const more = rightsIn(now).filter((right) => !had.has(right))
  const most = ({ buyers }: StoreAppManifest) => buyers.credit?.dailyMax ?? 0
  if (before.buyers.credit && most(now) > most(before)) more.push("gives more store credit")
  return more
}
