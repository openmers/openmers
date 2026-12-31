import type { PopupMemory, PopupVisitor } from "./popupRules"

const keep = (store: () => Storage, key: string, value?: string): string | null => {
  try {
    if (value !== undefined) store().setItem(key, value)
    return store().getItem(key)
  } catch {
    return null
  }
}
const local = () => localStorage
const session = () => sessionStorage

/** Who is looking, as far as this browser knows; the first page of a visit says where it came from. */
export function readVisitor(): PopupVisitor {
  if (!keep(local, "om-seen")) {
    keep(local, "om-seen", "1")
    keep(session, "om-new", "1")
  }
  const visit = keep(session, "om-visit") ?? keep(session, "om-visit", String(Date.now())) ?? ""
  const campaign = new URLSearchParams(location.search).get("utm_source") ?? ""
  const source =
    keep(session, "om-source") ??
    keep(session, "om-source", `${campaign} ${document.referrer}`) ??
    campaign
  return {
    now: Date.now(),
    visit,
    isNew: keep(session, "om-new") !== null,
    desktop: matchMedia("(min-width: 48rem)").matches,
    source,
  }
}

export function readMemory(id: string): PopupMemory {
  try {
    return JSON.parse(keep(local, `om-popup-${id}`) ?? "{}") as PopupMemory
  } catch {
    return {}
  }
}
export const writeMemory = (id: string, memory: PopupMemory) =>
  void keep(local, `om-popup-${id}`, JSON.stringify(memory))

/** Something was just put into the cart; a page that loads after it reads that once. */
export const markAdded = () => void keep(session, "om-added", "1")
export function takeAdded(): boolean {
  const added = keep(session, "om-added") === "1"
  if (added) keep(session, "om-added", "0")
  return added
}
