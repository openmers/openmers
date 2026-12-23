import { useStore } from "@nanostores/react"
import { useQuery } from "@tanstack/react-query"
import { rpc } from "./api"
import { $channel } from "./channel"
import { usePermissions } from "./permissions"

/** The active channel; `null` while loading, `undefined` without `channels:read`. */
export function useActiveChannel() {
  const code = useStore($channel)
  const { can } = usePermissions()
  const { data, isLoading } = useQuery({
    ...rpc.admin.channels.list.queryOptions(),
    enabled: can("channels:read"),
  })
  if (isLoading) return null
  return data?.find((channel) => (code ? channel.code === code : channel.isDefault))
}

/** Default currency of the active channel; `null` while loading, `undefined` without `channels:read`. */
export function useChannelCurrency(): string | null | undefined {
  const channel = useActiveChannel()
  return channel === null ? null : channel?.defaultCurrency
}
