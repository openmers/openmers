import { Checkbox, Hint, Text } from "@openmers/ui"
import { m } from "../../paraglide/messages.js"

export type ChannelOption = { id: string; code: string; isDefault?: boolean }

/** Multi-select over every channel; an empty set means the entity is offered nowhere. */
export function ChannelsField({
  channels,
  value,
  noun,
  disabled,
  error,
  onChange,
}: {
  channels: ChannelOption[]
  value: string[]
  /** Subject of the help text, e.g. "promotion" or "shipping method". */
  noun: string
  disabled: boolean
  error?: string
  onChange: (channelIds: string[]) => void
}) {
  function toggle(id: string, checked: boolean) {
    onChange(checked ? [...value, id] : value.filter((current) => current !== id))
  }

  // A shop with one channel has nothing to choose, unless this record is not on it.
  const [only, second] = channels
  if (only && !second && value.includes(only.id)) return null

  return (
    <fieldset className="flex flex-col gap-2" disabled={disabled}>
      <legend className="text-sm font-medium text-foreground">{m.channels()}</legend>
      <Text size="small" className="text-muted-foreground">
        {m.an_empty_selection_means_the_is_offered_on({ noun })}
      </Text>
      {channels.length === 0 ? (
        <Text size="small" className="text-muted-foreground">
          {m.no_channels_available()}
        </Text>
      ) : null}
      <div className="flex flex-wrap gap-4">
        {channels.map((channel) => (
          <div key={channel.id} className="flex items-center gap-2">
            <Checkbox
              checked={value.includes(channel.id)}
              disabled={disabled}
              aria-label={channel.code}
              onCheckedChange={(checked) => toggle(channel.id, checked)}
            />
            <Text size="small">{channel.code}</Text>
          </div>
        ))}
      </div>
      {error ? <Hint variant="error">{error}</Hint> : null}
    </fieldset>
  )
}
