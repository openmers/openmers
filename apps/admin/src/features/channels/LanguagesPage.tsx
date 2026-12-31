import { useStore } from "@nanostores/react"
import { Alert, SkeletonCard } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { $channel } from "../../lib/channel"
import { ChannelLanguages } from "./ChannelLanguages"

/** Settings → Languages: those of the channel picked at the top, else of the default one. */
export function LanguagesPage() {
  const code = useStore($channel)
  const list = useQuery(rpc.admin.channels.list.queryOptions())
  const channels = list.data ?? []
  const current =
    channels.find((item) => item.code === code) ??
    channels.find((item) => item.isDefault) ??
    channels[0]
  const id = current?.id ?? ""
  const channel = useQuery({
    ...rpc.admin.channels.get.queryOptions({ input: { id } }),
    enabled: id !== "",
  })
  const error = list.error ?? channel.error
  if (error) return <Alert variant="error">{toApiError(error).message}</Alert>
  if (!channel.data) return <SkeletonCard className="h-48" />
  return <ChannelLanguages page channel={channel.data} />
}
