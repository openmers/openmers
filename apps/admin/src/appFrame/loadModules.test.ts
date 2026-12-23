import { fromFrame } from "@openmers/contract/appFrame"
import { expect, it } from "vitest"
import { loadModules } from "./loadModules"

const provided = { react: { version: "19" } }

it("links the files of a page and what the frame provides", () => {
  const modules = {
    "page.tsx": `const r = require("./parts/row"); exports.default = () => r.text`,
    "parts/row.tsx": `exports.text = require("react").version + require("../util").tail`,
    "util.ts": `exports.tail = "!"`,
  }
  const Page = loadModules({ entry: "page.tsx", modules }, provided) as unknown as () => string
  expect(Page()).toBe("19!")
})

it.each([
  [`require("lodash")`, /"lodash" is not available/],
  [`require("./gone")`, /no file for import ".\/gone"/],
  [`exports.x = 1`, /no default export/],
])("says what is wrong with %s", (code, message) => {
  const page = { entry: "page.tsx", modules: { "page.tsx": code } }
  expect(() => loadModules(page, provided)).toThrow(message)
})

it("takes only known messages from the frame", () => {
  expect(fromFrame({ type: "openmers:app:run", id: 1, run: "a", input: 2, key: "x" })).toEqual({
    type: "openmers:app:run",
    id: 1,
    run: "a",
    input: 2,
  })
  const answer = { type: "openmers:app:answer", key: "slot", value: "x".repeat(300) }
  expect(fromFrame(answer)).toEqual({ ...answer, value: "x".repeat(200) })
  for (const bad of [
    null,
    "x",
    {},
    { type: "openmers:app:run", id: "1", run: "a" },
    { type: "navigate" },
    { ...answer, key: "another.app" },
  ]) {
    expect(fromFrame(bad)).toBeNull()
  }
})
