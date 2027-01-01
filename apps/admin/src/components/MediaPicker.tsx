import {
  Hint,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@openmers/ui"
import type { ReactNode } from "react"
import { IMAGE_ACCEPT } from "../lib/richTextImageUpload"
import { lower } from "../lib/text"
import { m } from "../paraglide/messages.js"
import { UploadButton } from "./UploadButton"

export type MediaOption = {
  publicId: string
  /** Empty when the stored item is shown without a known URL. */
  url: string
  fileName?: string | null
}

export function mediaLabel(item: MediaOption): string {
  const name = item.fileName?.trim()
  return name ? name : item.publicId
}

/** Offers every option plus a placeholder for a selection that is not in the loaded page. */
export function mediaOptionsFor(value: string, options: readonly MediaOption[]): MediaOption[] {
  if (value === "" || options.some((item) => item.publicId === value)) return [...options]
  return [{ publicId: value, url: "", fileName: null }, ...options]
}

/** Image-library picker: file-name labels, per-option thumbnails and the option for an unloaded selection. */
export function MediaPicker({
  id,
  label,
  value,
  options,
  noneLabel,
  onChange,
  previewAlt = "",
  previewClassName = "object-cover",
  hint,
  canUpload = false,
  accept = IMAGE_ACCEPT,
}: {
  id: string
  /** Missing when the caller shows its own label for `id`. */
  label?: string
  /** Selected media `public_id`, or empty for none. */
  value: string
  options: readonly MediaOption[]
  noneLabel: string
  onChange: (value: string) => void
  previewAlt?: string
  previewClassName?: string
  hint?: ReactNode
  /** Adds an upload button that selects the new image. */
  canUpload?: boolean
  /** What the upload button takes. */
  accept?: string
}) {
  const all = mediaOptionsFor(value, options)
  const selected = all.find((item) => item.publicId === value)

  return (
    <div className="flex flex-col gap-1">
      {label ? <Label htmlFor={id}>{label}</Label> : null}
      <div className="flex items-center gap-3">
        <Select
          value={value || "none"}
          onValueChange={(next) => onChange(next === "none" ? "" : next)}
        >
          <SelectTrigger id={id}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">{noneLabel}</SelectItem>
            {all.map((item) => {
              const text = mediaLabel(item)
              return (
                <SelectItem key={item.publicId} value={item.publicId} textValue={text}>
                  <span className="flex items-center gap-2">
                    {item.url ? (
                      <img
                        src={item.url}
                        alt=""
                        className="h-6 w-6 shrink-0 rounded border border-border object-cover"
                      />
                    ) : null}
                    <span className="truncate">{text}</span>
                  </span>
                </SelectItem>
              )
            })}
          </SelectContent>
        </Select>
        {selected?.url ? (
          <img
            src={selected.url}
            alt={previewAlt}
            className={`h-16 w-16 rounded border border-border ${previewClassName}`}
          />
        ) : null}
        {canUpload ? (
          <UploadButton
            accept={accept}
            label={
              label
                ? m.upload({ label: lower(label) })
                : accept === IMAGE_ACCEPT
                  ? m.upload_image()
                  : undefined
            }
            onUploaded={onChange}
          />
        ) : null}
      </div>
      {hint ? <Hint>{hint}</Hint> : null}
    </div>
  )
}
