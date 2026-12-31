import { Hint, Input, Label } from "@openmers/ui"
import { CalendarClock, Eye, Info } from "@openmers/ui/icons"
import { dateInput, dateMs } from "../../lib/dateInput"
import { m } from "../../paraglide/messages.js"
import { AudienceFields } from "./AudienceFields"
import { ConfigFields } from "./ConfigFields"
import { OFFER_FIELDS } from "./fields"
import type { OfferTab } from "./fields/types"
import { OFFER_LOOKS } from "./kinds"
import { SettingsCard } from "./SettingsCard"
import type { OfferDraft } from "./useOfferDraft"

/** The cards of one part of the editor, and with `step` only those of that step. */
export function OfferCards({
  draft,
  tab,
  step,
}: {
  draft: OfferDraft
  tab: OfferTab
  step?: string
}) {
  const { shown, setConfig, expect } = draft
  const groups = OFFER_FIELDS[shown.kind].filter(
    (group) =>
      group.tab === tab &&
      (!group.step || group.step === step) &&
      (!group.when || group.when(shown.config)),
  )
  return groups.map(({ title, icon, hint, fields }) => (
    <SettingsCard key={title} icon={icon} title={title} hint={hint}>
      <ConfigFields fields={fields} config={shown.config} onSet={setConfig} onExpect={expect} />
    </SettingsCard>
  ))
}

export function NameCard({ draft }: { draft: OfferDraft }) {
  return (
    <SettingsCard icon={Info} title={m.offers_info()}>
      <div className="flex flex-col gap-1">
        <Label htmlFor="offer-name">{m.name()}</Label>
        <Input
          id="offer-name"
          maxLength={200}
          value={draft.shown.name}
          onChange={(event) => draft.set({ name: event.target.value })}
        />
        <Hint>{m.offers_name_hint()}</Hint>
      </div>
    </SettingsCard>
  )
}

/** Who sees it, and from when to when. */
export function AudienceCards({ draft }: { draft: OfferDraft }) {
  const { shown, set, setAudience } = draft
  const date = (key: "startsAt" | "endsAt", label: string, hint: string) => (
    <div className="flex min-w-0 flex-col gap-1">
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
    <>
      {OFFER_LOOKS[shown.kind].forAll ? null : (
        <SettingsCard icon={Eye} title={m.offers_where()}>
          <AudienceFields value={shown.audience} onSet={setAudience} />
        </SettingsCard>
      )}
      <SettingsCard icon={CalendarClock} title={m.offers_when()}>
        <div className="@container">
          <div className="grid gap-3 @sm:grid-cols-2">
            {date("startsAt", m.starts_at(), m.offers_starts_hint())}
            {date("endsAt", m.ends_at(), m.offers_ends_hint())}
          </div>
        </div>
      </SettingsCard>
    </>
  )
}
