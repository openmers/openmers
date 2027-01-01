import type { MediaItem } from "@openmers/ui"
import { useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../../lib/api"
import { uploadMedia } from "../../../lib/uploadMedia"

/** `file` is missing for one that is in the media library already. */
type DraftItem = MediaItem & { file?: File }

/** Pictures of a product that is not stored yet: files wait here and are sent once it is there. */
export function useDraftMedia() {
  const queryClient = useQueryClient()
  const [items, setItems] = useState<DraftItem[]>([])

  /** False when some of them were not written; the others are on the product. */
  async function save(publicId: string): Promise<boolean> {
    if (items.length === 0) return true
    const mediaIds: string[] = []
    let all = true
    for (const { id, file } of items) {
      try {
        mediaIds.push(file ? await uploadMedia(file, "public") : id)
      } catch {
        all = false
      }
    }
    if (mediaIds.length > 0) await rpc.admin.products.media.set({ publicId, mediaIds })
    for (const { src, file } of items) if (file) URL.revokeObjectURL(src)
    void queryClient.invalidateQueries({ queryKey: rpc.admin.media.key() })
    return all
  }

  return {
    items,
    setItems: (next: MediaItem[]) => setItems(next),
    addFiles: (files: File[]) =>
      setItems([
        ...items,
        ...files.map((file) => {
          const src = URL.createObjectURL(file)
          return { id: src, src, alt: file.name, video: file.type.startsWith("video/"), file }
        }),
      ]),
    pick: (item: MediaItem) => setItems([...items, item]),
    save,
  }
}
