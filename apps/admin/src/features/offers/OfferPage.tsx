import type { OfferAudience, OfferKind } from "@openmers/contract/offers"
import { Alert, Button, Container, Hint, Input, Label, SkeletonPage, toast } from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { SettingsPage, SettingsSection } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { dateInput, dateMs } from "../../lib/dateInput"
import { usePermissions } from "../../lib/permissions"
import { useUnsavedGuard } from "../../lib/useUnsavedGuard"
import { m } from "../../paraglide/messages.js"
import { usePageTitle } from "../shell/usePageTitle"
import { AudienceFields } from "./AudienceFields"
import { ConfigFields } from "./ConfigFields"
import { OFFER_FIELDS } from "./fields"
import { flowOf } from "./flows"
import type { Offer, OfferPatch } from "./kinds"
import { OFFER_LOOKS } from "./kinds"
import { OfferActions } from "./OfferActions"
import { OfferFlow } from "./OfferFlow"
import { OfferPreview } from "./OfferPreview"
import { OfferStatus } from "./OfferStatus"

/** One sales tool: its preview, which the assistant works on, and its settings as a form. */
export function OfferPage({ offerId }: { offerId: string }) {
  const query = useQuery(rpc.admin.offers.get.queryOptions({ input: { publicId: offerId } }))
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  return query.data ? <OfferEditor offer={query.data} /> : <SkeletonPage />
}

/** The step the preview opens at. */
const FIRST: { [K in OfferKind]?: string } = { popup: "window", after: "0" }
const STATS: { [K in OfferKind]?: (stats: Offer["stats"]) => string } = {
  popup: m.offers_stats_signups,
  after: m.offers_stats_after,
}

function OfferEditor({ offer }: { offer: Offer }) {
  const canWrite = usePermissions().can("promotions:write")
  const queryClient = useQueryClient()
  // Only what was changed here, so what the assistant changes meanwhile shows beside it.
  const [patch, setPatch] = useState<OfferPatch>({})
  const dirty = Object.keys(patch).length > 0
  const shown = {
    ...offer,
    ...patch,
    config: { ...offer.config, ...patch.config },
    audience: { ...offer.audience, ...patch.audience } as OfferAudience,
  }
  const { publicId, kind, stats } = offer
  const steps = flowOf(offer)
  const [step, setStep] = useState(FIRST[kind] ?? "")
  const [showing, setShowing] = useState(FIRST[kind])
  const groups = OFFER_FIELDS[kind].filter(({ when }) => !when || when(shown.config))
  usePageTitle(offer.name)
  useUnsavedGuard(dirty, m.your_changes_have_not_been_saved())
  const save = useMutation({
    mutationFn: () => rpc.admin.offers.update({ publicId, ...patch }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: rpc.admin.offers.key() })
      setPatch({})
      toast.success(m.offers_saved())
    },
  })
  const set = (change: OfferPatch) => setPatch((now) => ({ ...now, ...change }))
  const setConfig = (key: string, value: unknown) =>
    setPatch((now) => ({ ...now, config: { ...now.config, [key]: value } }))
  const setAudience = (change: Partial<OfferAudience>) =>
    setPatch((now) => ({ ...now, audience: { ...now.audience, ...change } }))
  const date = (key: "startsAt" | "endsAt", label: string, hint: string) => (
    <div className="flex flex-col gap-1">
      <Label htmlFor={`offer-${key}`}>{label}</Label>
      <Input
        id={`offer-${key}`}
        type="datetime-local"
        value={dateInput(shown[key])}
        onChange={(event) => set({ [key]: dateMs(event.target.value) })}
      />
      <Hint>{hint}</Hint>
    </div>
  )

  return (
    <SettingsPage
      wide
      title={offer.name}
      hint={(STATS[kind] ?? m.offers_stats)(stats)}
      action={
        <>
          <OfferStatus status={offer.status} />
          {canWrite ? <OfferActions offer={offer} dirty={dirty} /> : null}
        </>
      }
    >
      {steps.length > 0 ? (
        <OfferFlow
          steps={steps}
          chosen={step}
          onChoose={({ id, shows }) => {
            setStep(id)
            if (shows) setShowing(id)
          }}
          onSettings={(group) => {
            const index = groups.findIndex(({ title }) => title === group)
            document.getElementById(`offer-group-${index}`)?.scrollIntoView({ block: "start" })
          }}
        />
      ) : null}
      <OfferPreview offer={offer} step={showing} />
      <form
        noValidate
        onSubmit={(event: FormEvent) => {
          event.preventDefault()
          save.mutate()
        }}
      >
        <fieldset disabled={!canWrite || save.isPending} className="flex min-w-0 flex-col gap-8">
          {groups.map(({ title, fields }, index) => (
            <SettingsSection key={title} id={`offer-group-${index}`} title={title}>
              <Container className="flex flex-col gap-4">
                {index === 0 ? (
                  <div className="flex flex-col gap-1">
                    <Label htmlFor="offer-name">{m.name()}</Label>
                    <Input
                      id="offer-name"
                      maxLength={200}
                      value={shown.name}
                      onChange={(event) => set({ name: event.target.value })}
                    />
                    <Hint>{m.offers_name_hint()}</Hint>
                  </div>
                ) : null}
                <ConfigFields fields={fields} config={shown.config} onSet={setConfig} />
              </Container>
            </SettingsSection>
          ))}
          {OFFER_LOOKS[kind].forAll ? null : (
            <SettingsSection title={m.offers_where()}>
              <Container className="flex flex-col gap-4">
                <AudienceFields value={shown.audience} onSet={setAudience} />
              </Container>
            </SettingsSection>
          )}
          <SettingsSection title={m.offers_when()}>
            <Container className="grid gap-3 sm:grid-cols-2">
              {date("startsAt", m.starts_at(), m.offers_starts_hint())}
              {date("endsAt", m.ends_at(), m.offers_ends_hint())}
            </Container>
          </SettingsSection>
          {save.error ? <Alert variant="error">{toApiError(save.error).message}</Alert> : null}
          {dirty ? (
            <div className="sticky bottom-14 flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setPatch({})}>
                {m.cancel()}
              </Button>
              <Button type="submit" isLoading={save.isPending}>
                {m.save()}
              </Button>
            </div>
          ) : null}
        </fieldset>
      </form>
    </SettingsPage>
  )
}
