import { MIXED_TARGETS, mixedTarget } from "@openmers/contract/fieldKinds"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { MediaPicker } from "../../components/MediaPicker"
import { RecordListField } from "../../components/RecordListField"
import { rpc } from "../../lib/api"
import { usePermissions } from "../../lib/permissions"
import type { RecordType } from "../../lib/recordLookup"
import { IMAGE_ACCEPT, VIDEO_ACCEPT } from "../../lib/richTextImageUpload"
import { m } from "../../paraglide/messages.js"
import { kindLook } from "./fieldKinds"

type Props = {
  id: string
  /** Names the choice of the kind of record. */
  label: string
  /** `rules.to` of the field. */
  to: string
  /** The only files offered. */
  files?: "image" | "video"
  value: string
  disabled: boolean
  onChange: (value: string | null) => void
}

/** The record one reference value points at, found by name; a file is picked from the media library. */
export function ReferenceInput(props: Props) {
  const { id, to, value, disabled, onChange } = props
  if (to === "file") return <FileInput {...props} />
  if (to === "mixed") return <MixedInput {...props} />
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

function FileInput({ id, files, value, disabled, onChange }: Props) {
  const { can } = usePermissions()
  const media = useQuery({
    ...rpc.admin.media.list.queryOptions({ input: { limit: 100, mime: files && `${files}/` } }),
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
      accept={files === "video" ? VIDEO_ACCEPT : files ? IMAGE_ACCEPT : undefined}
      onChange={(next) => onChange(next || null)}
    />
  )
}

/** First the kind of record, then the record; the stored id tells its kind by itself. */
function MixedInput(props: Props) {
  const [chosen, setChosen] = useState("product")
  const types = useQuery(rpc.admin.contentTypes.list.queryOptions())
  const stored = props.value ? mixedTarget(props.value) : undefined
  // an entry is found by its type, which its id does not tell
  const kind = stored === "entry" ? chosen : (stored ?? chosen)
  const kinds = [
    ...Object.values(MIXED_TARGETS).filter((target) => target !== "entry"),
    ...(types.data?.items.map((type) => type.id) ?? []),
  ]
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
      <Select
        value={kind}
        disabled={props.disabled}
        onValueChange={(next) => {
          setChosen(next)
          props.onChange(null)
        }}
      >
        <SelectTrigger aria-label={m.record_kind({ label: props.label })} className="sm:w-44">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {kinds.map((target) => (
            <SelectItem key={target} value={target}>
              {kindLook(target, types.data?.items).label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <div className="min-w-0 flex-1">
        <ReferenceInput key={kind} {...props} to={kind} />
      </div>
    </div>
  )
}
