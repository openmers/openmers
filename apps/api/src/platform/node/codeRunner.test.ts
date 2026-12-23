import { spawnSync } from "node:child_process"
import { createRequire } from "node:module"
import { afterAll, describe, expect, it } from "vitest"
import { codeRunnerCases } from "../code/codeRunnerCases"
import { readsOrders } from "../code/shopStub"
import { nodeCodeRunner } from "./codeRunner"

// `workerd` comes with miniflare, which only the tests install; its platform package holds the program.
const inMiniflare = createRequire(
  createRequire(createRequire(import.meta.url).resolve("@openmers/test-utils")).resolve(
    "miniflare",
  ),
)
const workerd = (inMiniflare("workerd") as { default: string }).default
const walled = spawnSync("bwrap", ["--ro-bind", "/", "/", "--unshare-all", "true"]).status === 0

for (const sandbox of ["none", "bwrap"] as const) {
  describe.skipIf(sandbox === "bwrap" && !walled)(`code runner on Node, sandbox ${sandbox}`, () => {
    const runner = nodeCodeRunner({ workerd, sandbox })
    afterAll(() => runner.close())
    codeRunnerCases(() => ({ run: (run) => runner.run({ ...run, store: readsOrders }) }))

    const code = (body: string) => ({
      app: "loop",
      entry: "app.js",
      input: null,
      store: readsOrders,
      modules: { "app.js": `export default async () => { ${body} }` },
    })

    it("ends a busy loop and works again", async () => {
      const loop = await runner.run({ ...code("while (true) {}"), timeoutMs: 500 })
      expect(loop).toMatchObject({ ok: false, error: "TIMEOUT" })
      expect(await runner.run(code("return 1"))).toMatchObject({ ok: true, output: 1 })
    })

    it("keeps other runs going when one waits too long", async () => {
      const slow = {
        ...code("await new Promise((r) => setTimeout(r, 60_000))"),
        app: "slow",
        timeoutMs: 300,
      }
      const wait = "await new Promise((r) => setTimeout(r, 1500)); return 1"
      const [late, other] = await Promise.all([
        runner.run(slow),
        runner.run({ ...code(wait), app: "other" }),
      ])
      expect(late).toMatchObject({ ok: false, error: "TIMEOUT" })
      expect(other).toMatchObject({ ok: true, output: 1 })
    })

    it("survives code that eats memory", async () => {
      const eats = "const all = []; while (true) all.push(new Array(1e5).fill(Math.random()))"
      expect((await runner.run(code(eats))).ok).toBe(false)
      expect(await runner.run(code("return 1"))).toMatchObject({ ok: true, output: 1 })
    })
  })
}

it.each([
  ["is missing", "/nowhere/workerd", "ENOENT"],
  ["ends at once", process.execPath, "serve"],
])("says why when the program %s", async (_, workerd, reason) => {
  const runner = nodeCodeRunner({ workerd, sandbox: "none" })
  const run = {
    app: "a",
    entry: "a.js",
    modules: { "a.js": "export default () => 1" },
    input: null,
  }
  expect(await runner.run({ ...run, store: readsOrders })).toMatchObject({
    error: "UNAVAILABLE",
    message: expect.stringContaining(reason),
  })
  runner.close()
})
