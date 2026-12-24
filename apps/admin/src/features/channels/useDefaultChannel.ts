import { useState } from "react"
import { $channel } from "../../lib/channel"
import type { ChannelOption } from "./ChannelsField"

/**
 * Channels of a new record. The API links the request channel by itself, so that one shows as ticked until
 * somebody chooses; `chosen` stays null until then, and only a choice has to be sent with `setChannels`.
 */
export function useDefaultChannel(channels: ChannelOption[] | undefined) {
  const [chosen, choose] = useState<string[] | null>(null)
  const code = $channel.get()
  // No stored choice: the API resolves the channel from Host, shown here as the default one.
  const active = channels?.find((channel) => (code ? channel.code === code : channel.isDefault))
  return { channelIds: chosen ?? (active ? [active.id] : []), chosen, choose }
}
