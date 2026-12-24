import type { Pixel } from "@openmers/contract"
import { m } from "../../paraglide/messages.js"

export const PIXEL_KINDS: Record<Pixel["kind"], string> = {
  google: m.google_tag(),
  meta: m.meta_pixel(),
  custom: m.own_code(),
}

export const isPixelKind = (value: string): value is Pixel["kind"] =>
  Object.hasOwn(PIXEL_KINDS, value)

export function newPixel(kind: Pixel["kind"]): Pixel {
  const base = { id: crypto.randomUUID(), name: PIXEL_KINDS[kind], enabled: true }
  if (kind === "google") return { ...base, kind, tag: "", purpose: "analytics" }
  if (kind === "meta") return { ...base, kind, tag: "", purpose: "marketing" }
  return { ...base, kind, code: "", purpose: "analytics" }
}
