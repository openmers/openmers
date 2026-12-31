import { useState } from "react"
import type { StoreMessage } from "../../lib/hostBridge"
import { useShopUrl } from "../../lib/useShopUrl"
import { OFFER_LOOKS } from "./kinds"
import type { OfferDraft } from "./useOfferDraft"

/** What a preview shows: a page of the shop, and what that page is told once it is there. */
export type Preview = {
  url: string
  says: StoreMessage
  /** Loads the page again, with all that is typed. */
  onStale: () => void
}

/**
 * The shop with the sales tool in it, what was typed included; `step` picks one of its steps. The page
 * is loaded once: later changes are told to it, which is much quicker than another page.
 */
export function usePreview({ offer, typed, ahead }: OfferDraft): (step?: string) => Preview {
  const shop = useShopUrl()
  const { kind, publicId, updatedAt } = offer
  const [first, setFirst] = useState({ typed, updatedAt })
  return (step) => {
    const url = new URL(OFFER_LOOKS[kind].previewPath?.(publicId) ?? "/", shop)
    url.searchParams.set("om_pick", "1")
    url.searchParams.set("om_offer", publicId)
    // every step of a pop-up is in the page already
    if (step && kind === "popup") url.hash = `om_step=${step}`
    else if (step) url.searchParams.set("om_step", step)
    if (first.typed) url.searchParams.set("om_config", JSON.stringify(first.typed))
    url.searchParams.set("om_at", String(first.updatedAt))
    return {
      url: url.href,
      says: {
        type: "openmers:offer",
        config: typed ?? {},
        at: updatedAt,
        ahead,
        ...(kind === "after" ? { step } : {}),
      },
      onStale: () => setFirst({ typed, updatedAt }),
    }
  }
}
