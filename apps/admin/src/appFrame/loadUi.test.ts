import * as ui from "@openmers/ui"
import * as utils from "@openmers/ui/utils"
import { expect, it, vi } from "vitest"
import { uiParts } from "../../uiParts"
import { loadUi } from "./loadUi"
import { usedOf } from "./usedOf"

vi.stubGlobal("__UI_PARTS__", uiParts())

const script = (names: readonly string[]) =>
  `var _ui = require('@openmers/ui');\n${names.map((name) => `use(_ui.${name})`).join("\n")}`

it("finds every part of the kit an app can name", async () => {
  const names = Object.keys(ui).filter((name) => !(name in utils))
  const found = await loadUi({ entry: "page.tsx", modules: { "page.tsx": script(names) } })
  expect(names.filter((name) => found[name] !== (ui as Record<string, unknown>)[name])).toEqual([])
})

it("knows what the scripts use, and when it cannot know", () => {
  expect(usedOf({ a: script(["Table"]), b: script(["toast"]) })).toEqual(
    new Set(["Table", "toast"]),
  )
  expect(usedOf({ a: `require("react")` })).toEqual(new Set())
  expect(usedOf({ a: `var _ui = require('@openmers/ui'); all(_ui)` })).toBeNull()
  expect(usedOf({ a: `_star(require('@openmers/ui'))` })).toBeNull()
})
