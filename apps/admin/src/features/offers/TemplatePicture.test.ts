import { OFFER_KINDS, OFFER_TEMPLATES } from "@openmers/contract/offers"
import { expect, it } from "vitest"

it("has a picture for every ready sales tool, and none left over", () => {
  const files = Object.keys(import.meta.glob("../../assets/offers/*.webp"))
  const names = files.map((file) => file.replace(/^.*\/|\.webp$/g, ""))
  const wanted = OFFER_KINDS.flatMap((kind) =>
    OFFER_TEMPLATES[kind]("en").map(({ id }) => `${kind}-${id}`),
  )
  expect(names.sort()).toEqual(wanted.sort())
})
