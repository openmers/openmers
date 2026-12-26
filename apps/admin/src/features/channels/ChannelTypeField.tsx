import {
  Hint,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@openmers/ui"
import { m } from "../../paraglide/messages.js"
import type { ChannelDetail } from "./channelForm"

type ChannelType = ChannelDetail["type"]

const TYPES: readonly { value: ChannelType; label: string }[] = [
  { value: "b2c", label: m.shoppers() },
  { value: "b2b", label: m.companies() },
  { value: "hybrid", label: m.shoppers_and_companies() },
]

/** Who buys in this channel. */
export function ChannelTypeField({
  value,
  onChange,
}: {
  value: ChannelType
  onChange: (value: ChannelType) => void
}) {
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor="channel-type">{m.who_buys_here()}</Label>
      <Select value={value} onValueChange={(next) => onChange(next as ChannelType)}>
        <SelectTrigger id="channel-type" aria-label={m.who_buys_here()}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {TYPES.map((type) => (
            <SelectItem key={type.value} value={type.value}>
              {type.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Hint>{m.companies_also_get_a_quick_order_page()}</Hint>
    </div>
  )
}
