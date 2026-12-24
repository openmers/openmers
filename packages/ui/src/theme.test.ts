import { execFileSync } from "node:child_process"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

const uiRoot = join(process.cwd(), "packages/ui")
// The CLI entry itself: the `.bin` shim is a `.cmd` file on Windows and cannot be spawned directly.
const tailwind = join(uiRoot, "../../node_modules/@tailwindcss/cli/dist/index.mjs")

let dir: string
let css: string

beforeAll(() => {
  dir = mkdtempSync(join(uiRoot, ".tailwind-"))
  const input = join(dir, "input.css")
  writeFileSync(
    input,
    [
      '@import "tailwindcss";',
      '@import "../src/theme.css";',
      '@source inline("bg-card text-foreground squircle animate-in data-open:bg-card group-data-horizontal/tabs:h-8 rounded-(--radius-card) dark:bg-card");',
    ].join("\n"),
  )
  execFileSync(process.execPath, [tailwind, "-i", input, "-o", join(dir, "output.css")], {
    cwd: uiRoot,
  })
  css = readFileSync(join(dir, "output.css"), "utf8")
})

afterAll(() => {
  rmSync(dir, { recursive: true, force: true })
})

describe("theme.css", () => {
  it("compiles the token utility classes with Tailwind 4", () => {
    expect(css).toContain(".bg-card")
    expect(css).toContain("background-color: var(--card)")
    expect(css).toContain(".text-foreground")
    expect(css).toContain("color: var(--foreground)")
    expect(css).toContain("corner-shape: superellipse(1.333)")
    expect(css).toContain("border-radius: var(--radius-card)")
    expect(css).toContain("--radius-card: 1.25rem")
    expect(css).toContain("@keyframes enter")
  })

  it("matches the state names Radix writes", () => {
    expect(css).toContain('[data-state="open"], [data-open]:not([data-open="false"])')
    expect(css).toMatch(/data-orientation="horizontal"[^{]*group-data-horizontal/)
  })

  it("supports both dark mode selectors", () => {
    expect(css).toContain(".dark")
    expect(css).toContain('[data-mode="dark"]')
    expect(css).toContain('.dark\\:bg-card:where(.dark, .dark *, [data-mode="dark"]')
  })
})
