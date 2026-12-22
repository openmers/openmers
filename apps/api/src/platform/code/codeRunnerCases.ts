import type { CodeRun, CodeRunner } from "@openmers/core"
import { expect, it } from "vitest"

/** The same promises on both targets (`cloudflare/codeRunner.ts`, `node/codeRunner.ts`). */
export function codeRunnerCases(
  runner: () => { run(run: Omit<CodeRun, "store">): ReturnType<CodeRunner["run"]> },
) {
  const run = (body: string, more: Partial<CodeRun> = {}) =>
    runner().run({
      app: "notes",
      entry: "app.js",
      input: null,
      modules: { "app.js": `export default async (input, { store, log }) => { ${body} }` },
      ...more,
    })

  it("gives the code its input and what the shop allows", async () => {
    const body = `log("asking", input); const r = await store("orders.list", input); return r`
    expect(await run(body, { input: { take: 1 } })).toEqual({
      ok: true,
      output: { orders: [{ id: "ord_1" }], asked: { take: 1 } },
      logs: ['asking {"take":1}'],
    })
  })

  it("refuses what the app may not do, as an error the code can catch", async () => {
    const refused = await run(`await store("orders.refund", {})`)
    expect(refused).toMatchObject({
      ok: false,
      error: "FAILED",
      message: "not allowed: orders.refund",
    })
    const caught = await run(`try { await store("orders.refund") } catch { return "kept going" }`)
    expect(caught).toMatchObject({ ok: true, output: "kept going" })
  })

  it("has no network, files or settings", async () => {
    const net = await run(`return (await fetch("https://example.com")).status`)
    expect(net).toMatchObject({ ok: false, error: "FAILED" })
    const body = `return await fetch("http://store/", { method: "POST", body: "{}" }).then(() => "open", () => "shut")`
    expect(await run(body)).toMatchObject({ output: "shut" })
    const modules = {
      "app.js": `import { env } from "cloudflare:workers"\nexport default () => Object.keys(env)`,
    }
    expect(await run("", { modules })).toMatchObject({ ok: true, output: [] })
    const files = {
      "app.js": `import fs from "node:fs"\nexport default () => fs.readFileSync("/etc/passwd", "utf8")`,
    }
    expect((await run("", { modules: files })).ok).toBe(false)
  })

  it("loads files that import each other and never an older version", async () => {
    const version = (n: number) => ({
      "app.js": `import { n } from "./lib/n.js"\nexport default () => n`,
      "lib/n.js": `export const n = ${n}`,
    })
    expect(await run("", { modules: version(1) })).toMatchObject({ output: 1 })
    expect(await run("", { modules: version(2) })).toMatchObject({ output: 2 })
  })

  it("keeps two apps with the same code apart", async () => {
    const modules = { "app.js": `let n = 0\nexport default () => ++n` }
    await run("", { modules, app: "one" })
    expect(await run("", { modules, app: "two" })).toMatchObject({ output: 1 })
  })

  it("stops waiting for code that never answers", async () => {
    const never = await run(`await new Promise((done) => setTimeout(done, 60_000))`, {
      timeoutMs: 300,
    })
    expect(never).toMatchObject({ ok: false, error: "TIMEOUT" })
    expect(await run("return 1")).toMatchObject({ ok: true, output: 1 })
  })

  it("reports broken code instead of throwing", async () => {
    expect((await run("", { modules: { "app.js": "export default (" } })).ok).toBe(false)
    expect(await run("return 1")).toMatchObject({ ok: true })
  })
}
