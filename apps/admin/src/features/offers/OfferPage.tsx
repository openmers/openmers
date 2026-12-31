import type { OfferKind } from "@openmers/contract/offers"
import { Alert, SkeletonPage } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import type { FormEvent } from "react"
import { SettingsPage } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { usePageTitle } from "../shell/usePageTitle"
import { FlowEditor, hasFlow } from "./FlowEditor"
import type { Offer } from "./kinds"
import { OfferActions } from "./OfferActions"
import { OfferStatus } from "./OfferStatus"
import { SaveBar } from "./SaveBar"
import { SplitEditor } from "./SplitEditor"
import { useOfferDraft } from "./useOfferDraft"

/** One sales tool: its settings, and the shop with it, where the assistant can be shown a part. */
export function OfferPage({ offerId }: { offerId: string }) {
  const query = useQuery(rpc.admin.offers.get.queryOptions({ input: { publicId: offerId } }))
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  return query.data ? <OfferEditor key={offerId} offer={query.data} /> : <SkeletonPage />
}

const STATS: { [K in OfferKind]?: (stats: Offer["stats"]) => string } = {
  popup: m.offers_stats_signups,
  after: m.offers_stats_after,
}

function OfferEditor({ offer }: { offer: Offer }) {
  const draft = useOfferDraft(offer)
  const { kind, name, stats, status } = offer
  usePageTitle(name)
  return (
    <form
      noValidate
      onSubmit={(event: FormEvent) => {
        event.preventDefault()
        if (draft.dirty) draft.save.mutate()
      }}
    >
      <SaveBar draft={draft} />
      <SettingsPage
        wide
        title={name}
        hint={(STATS[kind] ?? m.offers_stats)(stats)}
        action={
          <>
            <OfferStatus status={status} />
            {draft.canWrite ? <OfferActions offer={offer} dirty={draft.dirty} /> : null}
          </>
        }
      >
        {hasFlow(kind) ? <FlowEditor draft={draft} kind={kind} /> : <SplitEditor draft={draft} />}
      </SettingsPage>
    </form>
  )
}
