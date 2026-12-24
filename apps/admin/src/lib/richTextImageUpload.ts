import { toast } from "@openmers/ui"
import type { EditorImage } from "@openmers/ui/rich-text-editor"
import { m } from "../paraglide/messages.js"
import { resolveImageUrl, uploadMedia } from "./uploadMedia"

export const IMAGE_ACCEPT = "image/png,image/jpeg,image/webp,image/gif"
export const VIDEO_ACCEPT = "video/mp4,video/webm"

/** "hero-image.png" → "hero-image": a start the shop owner can correct. */
export function imageAlt(file: File): string {
  return file.name.replace(/\.[^.]+$/, "").trim() || m.image()
}

/** Puts an image of a text into the media library; a failure is told here and gives `null`. */
export async function uploadEditorImage(file: File): Promise<EditorImage | null> {
  try {
    if (!file.type.startsWith("image/")) throw new Error(m.only_image_files_can_be_uploaded())
    const src = await resolveImageUrl(await uploadMedia(file, "public"))
    return { src, alt: imageAlt(file) }
  } catch (error) {
    toast.error(error instanceof Error && error.message ? error.message : m.image_upload_failed())
    return null
  }
}
