import { useQuery } from "@tanstack/react-query"
import { MediaPicker } from "../../components/MediaPicker"
import { RecordListField } from "../../components/RecordListField"
import { rpc } from "../../lib/api"
import { usePermissions } from "../../lib/permissions"
import type { RecordType } from "../../lib/recordLookup"
import { m } from "../../paraglide/messages.js"

type Props = {
  id: string
  /** `rules.to` of the field. */
  to: string
  value: string
  disabled: boolean
  onChange: (value: string | null) => void
}

/** The record one reference value points at, found by name; a file is picked from the media library. */
export function ReferenceInput(props: Props) {
  const { id, to, value, disabled, onChange } = props
  if (to === "file") return <FileInput {...props} />
  return (
    <RecordListField
      id={id}
      type={to as RecordType}
      value={value}
      disabled={disabled}
      single
      onChange={(next) => onChange(next || null)}
    />
  )
}

function FileInput({ id, value, disabled, onChange }: Props) {
  const { can } = usePermissions()
  const media = useQuery({
    ...rpc.admin.media.list.queryOptions({ input: { limit: 100 } }),
    enabled: can("media:read"),
  })
  return (
    <MediaPicker
      id={id}
      value={value}
      options={(media.data?.items ?? []).map(({ id: publicId, fileName, image }) => ({
        publicId,
        fileName,
        url: image?.url ?? "",
      }))}
      noneLabel={m.not_set()}
      canUpload={!disabled && can("media:write")}
      onChange={(next) => onChange(next || null)}
    />
  )
}
