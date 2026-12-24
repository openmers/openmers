import { m } from "../paraglide/messages.js"
import { rpc } from "./api"

/**
 * The API's own links carry its configured address, but the admin may be open on the shop's: a browser
 * refuses that `PUT`, so it goes to the address in use, which serves the same path. A link to outside
 * storage stays as it is.
 */
export function uploadAddress(uploadUrl: string): string {
  const url = new URL(uploadUrl, window.location.origin)
  const own = url.pathname.startsWith("/storage/") && url.searchParams.has("sig")
  return own ? url.pathname + url.search : uploadUrl
}

/** Signed `PUT` then confirm; resolves to the ready media id or throws with the rejection reason. */
export async function uploadMedia(file: File, bucket: "public" | "private"): Promise<string> {
  const ticket = await rpc.admin.media.create({
    mime: file.type,
    bytes: file.size,
    fileName: file.name,
    bucket,
  })
  const put = await fetch(uploadAddress(ticket.uploadUrl), {
    method: "PUT",
    headers: ticket.headers,
    body: file,
  })
  if (!put.ok) throw new Error(m.upload_failed())
  const confirmed = await rpc.admin.media.confirm({ id: ticket.id })
  if (confirmed.status !== "ready")
    throw new Error(m.file_rejected({ reason: confirmed.reason ?? "type" }))
  return ticket.id
}

/** Newest media first; the just-confirmed image is on the first page. */
export async function resolveImageUrl(mediaId: string): Promise<string> {
  const page = await rpc.admin.media.list({ limit: 50, mime: "image/" })
  const item = page.items.find((entry) => entry.id === mediaId)
  if (!item?.image?.url) throw new Error(m.uploaded_image_is_not_available())
  return item.image.url
}
