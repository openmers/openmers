import { toast } from "@openmers/ui"
import { IMAGE_ACCEPT, VIDEO_ACCEPT } from "../../../lib/richTextImageUpload"
import { m } from "../../../paraglide/messages.js"

export const MEDIA_ACCEPT = `${IMAGE_ACCEPT},${VIDEO_ACCEPT}`

const MB = 1024 * 1024
// The server's own limits; said before a long upload instead of after it.
const limit = (file: File) => (file.type.startsWith("video/") ? 100 : 20) * MB

/** The files that may be stored; the others are named in a message. */
export function fitting(files: File[]): File[] {
  const fits = files.filter((file) => file.size <= limit(file))
  refuse(files.filter((file) => !fits.includes(file)))
  return fits
}

export function refuse(files: File[]) {
  if (files.length === 0) return
  toast.error(m.media_files_refused({ names: files.map((file) => file.name).join(", ") }))
}
