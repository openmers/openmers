import type { Pixel } from "@openmers/contract"
import { Button, Hint, Input, Label, Switch, Textarea } from "@openmers/ui"
import { ChoiceField } from "../../components/ChoiceField"

const PURPOSES = [
  { value: "analytics", label: "Analytics" },
  { value: "marketing", label: "Marketing" },
]
const TAG = {
  google: { label: "Google tag ID", placeholder: "G-ABC123DEF4" },
  meta: { label: "Meta pixel ID", placeholder: "1234567890123456" },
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
  onRemove,
}: {
  pixel: Pixel
  onChange: (pixel: Pixel) => void
  onRemove: () => void
}) {
  const id = `pixel-${pixel.id}`
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border p-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex min-w-48 flex-1 flex-col gap-1">
          <Label htmlFor={`${id}-name`}>Name</Label>
          <Input
            id={`${id}-name`}
            required
            maxLength={60}
            value={pixel.name}
            onChange={(event) => onChange({ ...pixel, name: event.target.value })}
          />
        </div>
        <div className="flex items-center gap-2 py-2">
          <Switch
            id={`${id}-enabled`}
            checked={pixel.enabled}
            onCheckedChange={(enabled) => onChange({ ...pixel, enabled })}
          />
          <Label htmlFor={`${id}-enabled`}>On</Label>
        </div>
        <Button type="button" size="small" variant="secondary" onClick={onRemove}>
          Remove
        </Button>
      </div>
      {pixel.kind === "custom" ? (
        <div className="flex flex-col gap-1">
          <Label htmlFor={`${id}-code`}>JavaScript</Label>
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
          <Hint>
            Runs apart from the page: it gets the events below but cannot read or change the shop.
          </Hint>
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
        label="Runs once the visitor agrees to"
        value={pixel.purpose}
        options={PURPOSES}
        disabled={false}
        onChange={(purpose) => onChange({ ...pixel, purpose: purpose as Pixel["purpose"] })}
      />
    </div>
  )
}
