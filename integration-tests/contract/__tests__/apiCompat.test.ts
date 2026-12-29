import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { gunzipSync } from "node:zlib"
import { describe, expect, it } from "vitest"
import { contract } from "../../../packages/contract/src"
import { type ApiShape, apiShape, breaks } from "../../../packages/contract/src/compat/apiShape"

// What the API of each release promised (`pnpm api:shape` writes the file at a release).
const FOLDER = join(import.meta.dirname, "../fixtures")
const releases = readdirSync(FOLDER)

/** Breaks that were decided on; each is in the changelog. */
const ACCEPTED = new Set([
  "admin.pages.legalTemplates → [].slug: removed", // templates come per language now
  "admin.stock.locations.rename: removed", // `admin.stock.locations.update`
  // the reminder is an automation now: `admin.automations`
  "admin.carts.reminder.get → enabled: removed",
  "admin.carts.reminder.update → enabled: removed",
  "admin.carts.reminder.update ← enabled: no longer taken",
])

describe("API compatibility", () => {
  it.each(releases)("keeps what clients of %s rely on", (file) => {
    const packed = readFileSync(join(FOLDER, file))
    const before = JSON.parse(gunzipSync(packed).toString()) as ApiShape
    expect(breaks(before, apiShape(contract)).filter((line) => !ACCEPTED.has(line))).toEqual([])
  })
})
