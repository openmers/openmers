import type { Pixel } from "@openmers/contract"
import { Hint, Input, Label, Textarea } from "@openmers/ui"
import { ChoiceField } from "../../components/ChoiceField"
import { SwitchRow } from "../../components/SettingsPage"
import { m } from "../../paraglide/messages.js"

const PURPOSES = [
  { value: "analytics", label: m.analytics() },
  { value: "marketing", label: m.marketing() },
]
const TAG = {
  google: { label: m.google_tag_id(), placeholder: "G-ABC123DEF4" },
  meta: { label: m.meta_pixel_id(), placeholder: "1234567890123456" },
}
const EXAMPLE = `analytics.subscribe("checkout_completed", (event) => {
  fetch("https://example.com/collect", {
    method: "POST",
    body: JSON.stringify(event),
  })
})`

/** One pixel: what it measures with and what the visitor agrees to. */
export function PixelFields({
  pixel,
  onChange,
}: {
  pixel: Pixel
  onChange: (pixel: Pixel) => void
}) {
  const id = `pixel-${pixel.id}`
  return (
    <>
      <SwitchRow
        label={m.on()}
        checked={pixel.enabled}
        onChange={(enabled) => onChange({ ...pixel, enabled })}
      />
      <div className="flex flex-col gap-1">
        <Label htmlFor={`${id}-name`}>{m.name()}</Label>
        <Input
          id={`${id}-name`}
          required
          maxLength={60}
          value={pixel.name}
          onChange={(event) => onChange({ ...pixel, name: event.target.value })}
        />
      </div>
      {pixel.kind === "custom" ? (
        <div className="flex flex-col gap-1">
          <Label htmlFor={`${id}-code`}>{m.javascript()}</Label>
          <Textarea
            id={`${id}-code`}
            required
            rows={8}
            maxLength={20000}
            spellCheck={false}
            className="font-mono"
            placeholder={EXAMPLE}
            value={pixel.code}
            onChange={(event) => onChange({ ...pixel, code: event.target.value })}
          />
          <Hint>{m.runs_apart_from_the_page_it_gets_the()}</Hint>
        </div>
      ) : (
        <div className="flex flex-col gap-1">
          <Label htmlFor={`${id}-tag`}>{TAG[pixel.kind].label}</Label>
          <Input
            id={`${id}-tag`}
            required
            placeholder={TAG[pixel.kind].placeholder}
            value={pixel.tag}
            onChange={(event) => onChange({ ...pixel, tag: event.target.value.trim() })}
          />
        </div>
      )}
      <ChoiceField
        id={`${id}-purpose`}
        label={m.runs_once_the_visitor_agrees_to()}
        value={pixel.purpose}
        options={PURPOSES}
        disabled={false}
        onChange={(purpose) => onChange({ ...pixel, purpose: purpose as Pixel["purpose"] })}
      />
    </>
  )
}
