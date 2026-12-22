import { TRACKING_PLACEHOLDER } from "./tracking"

// Public tracking pages, keyed by every spelling owners type (see `keyOf`). A page that takes no
// number in its address is stored as is: the buyer types the number there.
const PAGES: readonly (readonly [keys: readonly string[], page: string])[] = [
  [
    ["yurtici"],
    `https://www.yurticikargo.com/tr/online-servisler/gonderi-sorgula?code=${TRACKING_PLACEHOLDER}`,
  ],
  [["aras"], `https://kargotakip.araskargo.com.tr/mainpage.aspx?code=${TRACKING_PLACEHOLDER}`],
  [
    ["mng", "dhlecommerce", "dhlecommercetr", "dhlecommerceturkiye"],
    `https://kargotakip.dhlecommerce.com.tr/?takipNo=${TRACKING_PLACEHOLDER}`,
  ],
  [["surat"], "https://www.suratkargo.com.tr/KargoTakip/"],
  [["ptt"], "https://www.ptt.gov.tr/"],
  [["ups"], `https://www.ups.com/track?tracknum=${TRACKING_PLACEHOLDER}`],
  [["fedex"], `https://www.fedex.com/fedextrack/?trknbr=${TRACKING_PLACEHOLDER}`],
  [
    ["dhl", "dhlexpress"],
    `https://www.dhl.com/global-en/home/tracking.html?tracking-id=${TRACKING_PLACEHOLDER}`,
  ],
  [["usps"], `https://tools.usps.com/go/TrackConfirmAction?tLabels=${TRACKING_PLACEHOLDER}`],
]

/** "Yurtiçi Kargo", "YURTİÇİ" and "yurtici" are one carrier. */
const keyOf = (carrier: string): string =>
  carrier
    .normalize("NFD")
    .toLowerCase()
    .replaceAll("ı", "i")
    .replace(/[^a-z0-9]/g, "")
    .replace(/(kargo|cargo)$/, "")

/** Tracking page of a carrier we know by name; `null` for any other. */
export function knownCarrierPage(carrier: string): string | null {
  const key = keyOf(carrier)
  return PAGES.find(([keys]) => keys.includes(key))?.[1] ?? null
}
