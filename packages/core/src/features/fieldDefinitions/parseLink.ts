import { refuse } from "./refuse"

/** A full address; with `domains` only one of those sites or a part of them. */
export function webAddress(raw: unknown, domains: readonly string[] = []): string {
  const value = String(raw).trim()
  if (value.length > 2000 || !URL.canParse(value)) return refuse("must be a full web address")
  const { protocol, hostname } = new URL(value)
  if (!["http:", "https:", "mailto:", "tel:"].includes(protocol)) {
    return refuse("must be a full web address")
  }
  if (domains.length > 0 && !domains.some((site) => `.${hostname}`.endsWith(`.${site}`))) {
    return refuse(`must lead to: ${domains.join(", ")}`)
  }
  return value
}

/** A web address with the text that is shown for it. */
export function webLink(raw: unknown, domains?: readonly string[]) {
  const { text, url } = (raw ?? {}) as { text?: unknown; url?: unknown }
  if (url === undefined || url === "") return text ? refuse("needs a web address") : null
  if (text !== undefined && typeof text !== "string") return refuse("must be a text")
  const shown = text?.trim() ?? ""
  if (shown.length > 200) return refuse("must be at most 200 characters")
  return { text: shown, url: webAddress(url, domains) }
}
