import { Eye, Gift, Palette, SlidersHorizontal, Tag } from "@openmers/ui/icons"
import { useState } from "react"
import { m } from "../../paraglide/messages.js"
import { OFFER_FIELDS } from "./fields"
import type { OfferTab } from "./fields/types"
import { AudienceCards, NameCard, OfferCards } from "./OfferCards"
import { OfferPreview } from "./OfferPreview"
import { OfferTabs, type TabItem } from "./OfferTabs"
import { TwoColumns } from "./TwoColumns"
import type { OfferDraft } from "./useOfferDraft"

const TABS: TabItem<OfferTab>[] = [
  { id: "content", label: m.offers_tab_content(), icon: Tag },
  { id: "rewards", label: m.offers_rewards(), icon: Gift },
  { id: "visibility", label: m.visibility(), icon: Eye },
  { id: "style", label: m.offers_look(), icon: Palette },
  { id: "more", label: m.offers_tab_settings(), icon: SlidersHorizontal },
]

/** Settings in parts at the start, and the shop beside them, which stays in sight. */
export function SplitEditor({ draft }: { draft: OfferDraft }) {
  const [tab, setTab] = useState<OfferTab>("content")
  const groups = OFFER_FIELDS[draft.offer.kind]
  const tabs = TABS.filter(
    ({ id }) => id === "visibility" || groups.some((group) => group.tab === id),
  )
  return (
    <TwoColumns aside={<OfferPreview draft={draft} />}>
      <OfferTabs label={m.offers_tab_settings()} tabs={tabs} value={tab} onChange={setTab} />
      <fieldset disabled={draft.locked} className="flex min-w-0 flex-col gap-4">
        <OfferCards draft={draft} tab={tab} />
        {tab === "visibility" ? <AudienceCards draft={draft} /> : null}
        {tab === "content" ? <NameCard draft={draft} /> : null}
      </fieldset>
    </TwoColumns>
  )
}
