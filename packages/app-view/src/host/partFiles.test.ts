import * as kit from "@openmers/shop-ui"
import { expect, it } from "vitest"
import { fileOf } from "./partFiles"

it("finds the file of every part of the kit by its name", () => {
  const sources = import.meta.glob<string>("../../../shop-ui/src/components/*.tsx", {
    eager: true,
    query: "?raw",
    import: "default",
  })
  const named = Object.entries(sources).map(
    ([path, text]) => [path.split("/").at(-1)?.replace(".tsx", "") ?? "", text] as const,
  )
  const texts = new Map(named)
  const wrong = Object.keys(kit).filter((name) => {
    if (!/^[A-Z]/.test(name)) return false
    const file = fileOf(name, [...texts.keys()])
    return !file || !new RegExp(`\\b${name}\\b`).test(texts.get(file) ?? "")
  })
  expect(wrong).toEqual([])
})
