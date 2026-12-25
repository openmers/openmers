import type { AppShare, AppShared } from "@openmers/contract/appFrame"

/** Passes a page of this shop on; without a share menu on the device its address is copied. */
export async function shareAppPage({ path, text, by }: AppShare): Promise<AppShared> {
  const url = new URL(path, location.origin).href
  if (by === "whatsapp") {
    const message = encodeURIComponent(`${text} ${url}`.trim())
    window.open(`https://wa.me/?text=${message}`, "_blank", "noopener")
    return "opened"
  }
  if (by === "device" && navigator.share) {
    try {
      await navigator.share({ text, url })
      return "shared"
    } catch (error) {
      if ((error as Error).name === "AbortError") return "cancelled"
    }
  }
  await navigator.clipboard.writeText(url)
  return "copied"
}
