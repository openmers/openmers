import { parseManifest } from "@openmers/core"
import { afterAll, expect, it } from "vitest"
import { rpcAdminRoutes } from "../../rpc"
import { testCodeRunner } from "./__testing__/codeRunner"
import { draftProblems } from "./compile"
import { functionCode } from "./functionCode"

const codeRunner = testCodeRunner()
afterAll(() => codeRunner.close())

const files = {
  "functions/greet.ts": `import type { AppFunction } from "@openmers/app"
    import { hello } from "../lib/words"
    import { mark } from "./marks/end.js"
    const greet: AppFunction<{ name: string }> = async (input, { log }) => {
      log("ran" as string)
      return hello(input!.name) + mark
    }
    export default greet`,
  "lib/words.ts": `export const hello = (name: string): string => \`Hello \${name}\``,
  "functions/marks/end.ts": `export const mark = "!" satisfies string`,
  "admin/page.tsx": `import { hello } from "../lib/words"\nexport default () => <p>{hello("you")}</p>`,
}
const problems = (more: Record<string, string>, manifest: object = {}) => {
  const all: Record<string, string> = { ...files, ...more }
  const text = JSON.stringify({
    name: "Greeter",
    functions: { greet: { file: "functions/greet.ts" } },
    page: { file: "admin/page.tsx" },
    ...manifest,
  })
  const parsed = parseManifest(text, Object.keys(all))
  return draftProblems({ files: all, manifest: parsed, problem: null }, rpcAdminRoutes)
}

it("runs a function in TypeScript with files from other folders", async () => {
  const { entry, modules, problems: none } = functionCode(files, "functions/greet.ts")
  expect(none).toEqual([])
  expect(Object.keys(modules)).toEqual([
    "functions/greet.js",
    "lib/words.js",
    "functions/marks/end.js",
  ])
  const run = { app: "greeter", entry, modules, input: { name: "Ada" }, store: async () => null }
  expect(await codeRunner.run(run)).toMatchObject({ ok: true, output: "Hello Ada!", logs: ["ran"] })
})

it("names what is wrong in a function and leaves files of both sides alone", () => {
  expect(problems({})).toEqual([])
  expect(problems({ "lib/words.ts": `import x from "lodash"\nexport const hello = x` })).toEqual([
    `lib/words.ts: a function can import only the app's own files, not "lodash"`,
    expect.stringMatching(/^lib\/words\.ts: "lodash" is not available/),
  ])
  expect(problems({ "functions/greet.ts": `import "./gone"\nexport default () => 1` })).toEqual([
    `functions/greet.ts: no file for import "./gone"`,
  ])
  const typed = `export default (_: null, { store }: any) => store<{ id: string }>("orders.get", {})`
  expect(problems({ "functions/greet.ts": typed })).toEqual([
    `functions/greet.ts: orders.get needs "orders:read" in app.json permissions`,
  ])
  expect(problems({ "functions/greet.ts": "export default (" })[0]).toContain("functions/greet.ts")
})

it("lets a part of the shop load only what visitors may run", () => {
  const storefront = { cart: { file: "admin/page.tsx", load: "greet" }, functions: ["greet"] }
  expect(problems({}, { storefront })).toEqual([])
  expect(() => problems({}, { storefront: { ...storefront, functions: [] } })).toThrow(
    /cart loads "greet"/,
  )
})
