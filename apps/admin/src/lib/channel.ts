import { atom } from "nanostores"
import { readStored, writeStored } from "./storage"

export const CHANNEL_STORAGE_KEY = "openmers.admin.channel"

/** Active channel code; empty means the API resolves the channel from Host. The last choice survives reloads. */
export const $channel = atom<string>(
  readStored(CHANNEL_STORAGE_KEY) ?? import.meta.env.VITE_OPENMERS_CHANNEL ?? "",
)

$channel.listen((code) => writeStored(CHANNEL_STORAGE_KEY, code || null))

/** Same name as the API's `CHANNEL_HEADER`; the client must not import server-side core. */
export function channelHeaders(): Record<string, string> {
  const channel = $channel.get()
  return channel ? { "x-openmers-channel": channel } : {}
}

/** The channel a code stands for. Without a stored choice the API resolves it from Host: the default one here. */
export const channelOf = <C extends { code: string; isDefault?: boolean }>(
  channels: readonly C[] | undefined,
  code: string,
): C | undefined => channels?.find((item) => (code ? item.code === code : item.isDefault))
