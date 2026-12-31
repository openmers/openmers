/** Settings whose part of the sales tool has another name than they do. */
const PARTS: Record<string, string> = {
  buttonLabel: "button",
  declineLabel: "decline",
  legalText: "legal",
  successLabel: "successButton",
  teaserText: "teaser",
}

/**
 * Puts texts and colors in place while the admin types them. The rest, and all that is not on the
 * page yet, comes with the page the shop draws right after.
 */
export function showTyped(page: ParentNode, offer: string, config: object): void {
  const root = page.querySelector<HTMLElement>(`[data-offer="${offer}"]`)
  if (!root) return
  const { accent, accentText, background, backgroundEnd, color, ...texts } = config as Record<
    string,
    unknown
  >
  for (const [key, text] of Object.entries(texts)) {
    if (typeof text !== "string" || !text) continue
    const part = root.querySelector(`[data-offer-part="${PARTS[key] ?? key}"]`)
    // one with elements in it is more than this text
    if (part && part.tagName !== "IMG" && part.childElementCount === 0) part.textContent = text
  }
  const box = root.querySelector("dialog") ?? root
  if (typeof accent === "string") root.style.setProperty("--offer-accent", accent)
  if (typeof accentText === "string") root.style.setProperty("--offer-accent-text", accentText)
  if (typeof color === "string") box.style.color = color
  if (typeof background === "string" && !backgroundEnd) box.style.background = background
}
