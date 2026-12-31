import type { OfferKind } from "@openmers/contract/offers"
import { Plus } from "@openmers/ui/icons"

/** One picture for each ready sales tool, `<kind>-<template>.webp`. */
const PICTURES = import.meta.glob<string>("../../assets/offers/*.webp", {
  eager: true,
  query: "?url",
  import: "default",
})

/** Picture of a ready sales tool, so it is known at a glance; a plus for one without. */
export function TemplatePicture({ kind, id }: { kind: OfferKind; id: string }) {
  const src = PICTURES[`../../assets/offers/${kind}-${id}.webp`]
  return src ? (
    <img
      src={src}
      alt=""
      loading="lazy"
      className="aspect-video w-full rounded-lg bg-muted object-cover"
    />
  ) : (
    <span
      aria-hidden
      className="grid aspect-video w-full place-items-center rounded-lg border border-dashed bg-muted/50 text-muted-foreground"
    >
      <Plus className="size-10" />
    </span>
  )
}
