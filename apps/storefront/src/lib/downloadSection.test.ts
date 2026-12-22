import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

const file = readFileSync(
  new URL("../themes/default/components/DownloadSection.astro", import.meta.url),
  "utf8",
)

describe("DownloadSection", () => {
  it("labels each download button with its item label", () => {
    expect(file).toContain('aria-label={t("Download {file}", { file: item.label })}')
  })
})
