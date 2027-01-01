import { MediaGallery, type MediaItem } from "@openmers/ui"
import type { ReactNode } from "react"
import { fitting, MEDIA_ACCEPT, refuse } from "../../../components/media/fitting"
import { LibraryPicker } from "../../../components/media/LibraryPicker"
import { MediaDropzone } from "../../../components/media/MediaDropzone"
import { m } from "../../../paraglide/messages.js"

/** Pictures and videos of a product: a place to drop them, then the gallery that sorts them. */
export function ProductMedia({
  items,
  busy = false,
  hint,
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
      <MediaDropzone
        label={m.upload_images_or_videos()}
        hint={hint}
        accept={MEDIA_ACCEPT}
        busy={busy}
        library={library}
        onFiles={onFiles ? add : undefined}
      />
    </div>
  )
}
