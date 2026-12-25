import { Alert, Hint, Input, Label } from "@openmers/ui"
import { ChoiceField } from "../../components/ChoiceField"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { ThemeColorFields } from "../themes/ThemeColorFields"
import { applyColorField } from "../themes/themeForm"
import { ColorPreview } from "./ColorPreview"
import { LaunchCalendar } from "./LaunchTimeline"
import type { LaunchValues } from "./launchForm"
import { RecordChoices } from "./RecordChoices"
import type { useLaunchChoices } from "./useLaunchChoices"

/** Name, dates and what the launch changes. */
export function LaunchFields({
  id,
  value,
  choices,
  waiting,
  running,
  onChange,
}: {
  /** Missing on a new one. */
  id?: string
  value: LaunchValues
  choices: ReturnType<typeof useLaunchChoices>
  /** Not scheduled yet: warn about what is live now. */
  waiting: boolean
  /** Live: only its name and its end can still change. */
  running: boolean
  onChange: (value: LaunchValues) => void
}) {
  const { can } = usePermissions()
  const set = (change: Partial<LaunchValues>) => onChange({ ...value, ...change })
  const date = (key: "startsAt" | "endsAt", label: string, hint: string) => (
    <div className="flex flex-col gap-1">
      <Label htmlFor={`launch-${key}`}>{label}</Label>
      <Input
        id={`launch-${key}`}
        type="datetime-local"
        value={value[key]}
        disabled={running && key === "startsAt"}
        onChange={(event) => set({ [key]: event.target.value })}
      />
      <Hint>{hint}</Hint>
    </div>
  )
  const live = [...choices.promotions, ...choices.priceLists].some(
    (choice) => choice.live && [...value.promotions, ...value.priceLists].includes(choice.id),
  )
  return (
    <>
      <div className="flex flex-col gap-1">
        <Label htmlFor="launch-name">{m.name()}</Label>
        <Input
          id="launch-name"
          maxLength={200}
          value={value.name}
          onChange={(event) => set({ name: event.target.value })}
        />
        <Hint>{m.launch_name_hint()}</Hint>
      </div>
      <ChoiceField
        id="launch-kind"
        label={m.launch_kind()}
        value={value.temporary ? "temporary" : "stays"}
        options={[
          { value: "temporary", label: m.launch_kind_temporary() },
          { value: "stays", label: m.launch_kind_stays() },
        ]}
        disabled={false}
        onChange={(kind) => set({ temporary: kind === "temporary" })}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        {date("startsAt", m.starts_at(), m.launch_starts_hint())}
        {value.temporary ? date("endsAt", m.ends_at(), m.launch_ends_hint()) : null}
      </div>
      <LaunchCalendar id={id} value={value} />
      <fieldset disabled={running} className="flex min-w-0 flex-col gap-4">
        <RecordChoices
          label={m.promotions()}
          hint={m.launch_promotions_hint()}
          empty={m.no_promotions_to_choose()}
          choices={choices.promotions}
          value={value.promotions}
          onChange={(promotions) => set({ promotions })}
        />
        {can("prices:write") ? (
          <RecordChoices
            label={m.price_lists_2()}
            hint={m.launch_price_lists_hint()}
            empty={m.no_price_lists_to_choose()}
            choices={choices.priceLists}
            value={value.priceLists}
            onChange={(priceLists) => set({ priceLists })}
          />
        ) : null}
        {waiting && live && value.startsAt ? (
          <Alert variant="warning">{m.launch_live_now_hint()}</Alert>
        ) : null}
        {can("themes:write") ? (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 font-medium text-sm">{m.theme_colors()}</legend>
            <ThemeColorFields
              settings={value.theme}
              onChange={(key, color) => set({ theme: applyColorField(value.theme, key, color) })}
            />
            <Hint>{m.launch_colors_hint()}</Hint>
            <ColorPreview theme={value.theme} />
          </fieldset>
        ) : null}
      </fieldset>
    </>
  )
}
