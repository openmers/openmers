import { useQuery } from "@tanstack/react-query"
import { MediaPicker } from "../../components/MediaPicker"
import { rpc } from "../../lib/api"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { coverMediaOptions } from "../blog/postsForm"
import type { StoreSettings } from "./storeSections"

/** Picks the logo from the media library, or uploads one. */
export function StoreLogoField({
  settings,
  value,
  onChange,
}: {
  settings: StoreSettings
  value: string | null
  onChange: (value: string | null) => void
}) {
  const { can } = usePermissions()
  const media = useQuery({
    ...rpc.admin.media.list.queryOptions({ input: { limit: 50, mime: "image/" } }),
    enabled: can("media:read"),
  })
  const current =
    settings.logoMediaId && settings.logoUrl
      ? { publicId: settings.logoMediaId, url: settings.logoUrl }
      : null
  return (
    <MediaPicker
      id="store-logo"
      label={m.logo()}
      value={value ?? ""}
      options={coverMediaOptions(media.data?.items ?? [], current)}
      noneLabel={m.no_logo()}
      previewAlt={m.selected_logo()}
      previewClassName="object-contain"
      hint={m.shown_at_the_top_of_your_storefront_in()}
      canUpload={can("media:write")}
      onChange={(next) => onChange(next || null)}
    />
  )
}
