import { Dropzone, DropzoneAction, DropzoneHint, MediaGallery, type MediaItem } from "@openmers/ui"
import type { ReactNode } from "react"
import backpack from "../../../assets/dropzone/backpack.webp"
import lamp from "../../../assets/dropzone/lamp.webp"
import mug from "../../../assets/dropzone/mug.webp"
import sneaker from "../../../assets/dropzone/sneaker.webp"
import { m } from "../../../paraglide/messages.js"
import { fitting, MEDIA_ACCEPT, refuse } from "./fitting"
import { LibraryPicker } from "./LibraryPicker"

const Sample = ({ src }: { src: string }) => (
  <img
    src={src}
    alt=""
    draggable={false}
    className="size-10 object-contain transition-transform duration-300 ease-(--ease-spring) group-hover/dropzone:scale-110"
  />
)

/** Pictures and videos of a product: a place to drop them, then the gallery that sorts them. */
export function ProductMedia({
  items,
  busy = false,
  hint = m.upload_images_or_videos(),
  actions,
  onItemsChange,
  onFiles,
  onPick,
}: {
  items: MediaItem[]
  /** While a change is being stored. */
  busy?: boolean
  hint?: string
  /** Above, at the end of the line. */
  actions?: ReactNode
  onItemsChange?: (items: MediaItem[]) => void
  onFiles?: (files: File[]) => void
  /** One chosen from the media library. */
  onPick?: (item: MediaItem) => void
}) {
  const add = (files: File[]) => {
    const fits = fitting(files)
    if (fits.length > 0) onFiles?.(fits)
  }
  const library = onPick ? (
    <LibraryPicker taken={items.map((item) => item.id)} disabled={busy} onPick={onPick} />
  ) : null

  if (items.length > 0)
    return (
      <MediaGallery
        items={items}
        accept={MEDIA_ACCEPT}
        disabled={busy}
        onItemsChange={onItemsChange}
        onAdd={onFiles ? add : undefined}
        onReject={refuse}
        actions={
          <>
            {library}
            {actions}
          </>
        }
      />
    )
  return (
    <div className="flex flex-col gap-2">
      {actions ? <div className="flex justify-end">{actions}</div> : null}
      <div className="relative">
        <Dropzone
          accept={MEDIA_ACCEPT}
          disabled={busy || !onFiles}
          aria-label={m.upload_images_or_videos()}
          onFiles={add}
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
    </div>
  )
}
