import { useQuery } from "@tanstack/react-query"
import { MediaPicker } from "../../components/MediaPicker"
import { rpc } from "../../lib/api"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { coverMediaOptions } from "../blog/postsForm"

/** A picture of the shop's media, kept by its address. */
export function ImageField({
  id,
  label,
  value,
  onChange,
}: {
  id: string
  label: string
  value: string
  onChange: (url: string) => void
}) {
  const { can } = usePermissions()
  const media = useQuery({
    ...rpc.admin.media.list.queryOptions({ input: { limit: 50, mime: "image/" } }),
    enabled: can("media:read"),
  })
  const items = media.data?.items ?? []
  // one that is older than the list, or from another address, is known by the address alone
  const known = items.find(({ image }) => image?.url === value)
  const current = value && !known ? { publicId: value, url: value } : null
  return (
    <MediaPicker
      id={id}
      label={label}
      value={known?.id ?? value}
      options={coverMediaOptions(items, current)}
      noneLabel={m.offers_image_none()}
      canUpload={can("media:write")}
      onChange={async (picked) => {
        const find = (list: typeof items) => list.find(({ id }) => id === picked)?.image?.url
        const url = find(items)
        if (!picked || url) onChange(url ?? "")
        // a fresh upload is not in the list yet
        else onChange(find((await media.refetch()).data?.items ?? []) ?? "")
      }}
    />
  )
}
