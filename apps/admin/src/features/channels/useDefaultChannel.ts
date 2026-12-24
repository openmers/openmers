import { useStore } from "@nanostores/react"
import { useState } from "react"
import { $channel, channelOf } from "../../lib/channel"
import type { ChannelOption } from "./ChannelsField"

/**
 * Channels of a new record. The API links the request channel by itself, so that one shows as ticked until
 * somebody chooses; `chosen` stays null until then, and only a choice has to be sent with `setChannels`.
 */
export function useDefaultChannel(channels: ChannelOption[] | undefined) {
  const [chosen, choose] = useState<string[] | null>(null)
  const active = channelOf(channels, useStore($channel))
  return { channelIds: chosen ?? (active ? [active.id] : []), chosen, choose }
}
