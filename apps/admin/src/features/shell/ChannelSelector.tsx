import { useStore } from "@nanostores/react"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Text } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { $channel } from "../../lib/channel"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"

/** Picks the channel sent as `x-openmers-channel`; `App` reads the data again for the new one. A shop with one channel has nothing to pick. */
export function ChannelSelector() {
  const channel = useStore($channel)
  const { can } = usePermissions()
  const query = useQuery({
    ...rpc.admin.channels.list.queryOptions(),
    enabled: can("channels:read"),
  })
  const channels = query.data ?? []

  if (!query.error && channels.length < 2) return null
  const error = query.error ? toApiError(query.error).message : null

  return (
    <div className="flex items-center gap-2">
      <Select
        value={channel || undefined}
        onValueChange={(code) => $channel.set(code)}
        size="small"
        disabled={channels.length === 0}
      >
        <SelectTrigger aria-label={m.channel()} className="w-32 md:w-48">
          <SelectValue placeholder={m.default_channel()} />
        </SelectTrigger>
        <SelectContent>
          {channels.map((item) => (
            <SelectItem key={item.id} value={item.code}>
              {item.code} ({item.defaultCurrency})
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {error && (
        <Text
          size="small"
          role="alert"
          title={error}
          className="text-destructive whitespace-nowrap"
        >
          {m.channels_unavailable()}
        </Text>
      )}
    </div>
  )
}
