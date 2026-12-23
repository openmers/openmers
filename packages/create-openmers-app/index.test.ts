import { spawnSync } from "node:child_process"
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, beforeEach, expect, it } from "vitest"

const script = fileURLToPath(new URL("./index.js", import.meta.url))
let dir = ""

/** A stand-in on the PATH that notes how it was called. */
function tool(name: string) {
  const file = join(dir, "bin", name)
  const clone = 'if [ "$1" = clone ]; then /bin/mkdir -p "$5"; fi'
  writeFileSync(file, `#!/bin/sh\necho "${name} $*" >> "${dir}/calls"\n${clone}\n`)
  chmodSync(file, 0o755)
}
const create = (...args: string[]) =>
  spawnSync(process.execPath, [script, ...args], {
    cwd: dir,
    env: { PATH: join(dir, "bin") },
    encoding: "utf8",
  })
const calls = () => readFileSync(join(dir, "calls"), "utf8")

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "create-openmers-"))
  mkdirSync(join(dir, "bin"))
  tool("git")
  tool("npx")
})
afterEach(() => rmSync(dir, { recursive: true }))

it("fetches the shop and installs it with the pnpm at hand", () => {
  tool("pnpm")
  const result = create("my-shop")
  expect(result.status).toBe(0)
  expect(calls()).toContain("git clone --depth 1 https://github.com/openmers/openmers.git my-shop")
  expect(calls()).toContain("pnpm install")
  expect(result.stdout).toContain("cd my-shop\n  pnpm start")
})

it("goes through npx on a computer without pnpm", () => {
  const result = create("my-shop")
  expect(calls()).toContain("npx --yes pnpm@10 install")
  expect(result.stdout).toContain("npx --yes pnpm@10 start")
})

it("touches nothing when the folder is in use or its name is unsafe", () => {
  for (const folder of ["bin", "../up", "--upload-pack=x", "a;b"]) {
    expect(create(folder).status).toBe(1)
  }
  expect(existsSync(join(dir, "calls"))).toBe(false)
})
