import { Dropzone, DropzoneAction, DropzoneHint } from "@openmers/ui"
import type { ReactNode } from "react"
import backpack from "../../assets/dropzone/backpack.webp"
import lamp from "../../assets/dropzone/lamp.webp"
import mug from "../../assets/dropzone/mug.webp"
import sneaker from "../../assets/dropzone/sneaker.webp"
import { m } from "../../paraglide/messages.js"
import { refuse } from "./fitting"

const Sample = ({ src }: { src: string }) => (
  <img
    src={src}
    alt=""
    draggable={false}
    className="size-10 object-contain transition-transform duration-300 ease-(--ease-spring) group-hover/dropzone:scale-110"
  />
)

/** An empty place for pictures, with a few things standing in it: drop, browse or take from the library. */
export function MediaDropzone({
  label,
  hint = label,
  accept,
  multiple = true,
  busy = false,
  library,
  onFiles,
}: {
  label: string
  hint?: string
  accept: string
  multiple?: boolean
  /** While a file is on its way. */
  busy?: boolean
  /** The button of the media library. */
  library?: ReactNode
  /** Missing when the admin may not upload. */
  onFiles?: (files: File[]) => void
}) {
  return (
    <div className="relative">
      <Dropzone
        accept={accept}
        multiple={multiple}
        disabled={busy || !onFiles}
        aria-label={label}
        onFiles={(files) => onFiles?.(files)}
        onReject={refuse}
      >
        <span className="flex items-center gap-4 sm:gap-7">
          <Sample src={sneaker} />
          <Sample src={mug} />
          <DropzoneAction />
          <Sample src={lamp} />
          <Sample src={backpack} />
        </span>
        <DropzoneHint>{busy ? m.saving() : hint}</DropzoneHint>
      </Dropzone>
      {library ? <div className="absolute end-2 top-2">{library}</div> : null}
    </div>
  )
}
