import { execFileSync } from "node:child_process"
import { join } from "node:path"
import { expect, it } from "vitest"

it("loads the root store.config.ts the way the server does", () => {
  // Vitest resolves modules its own way; the runtime loader once saw the config as empty
  const api = join(import.meta.dirname, "..")
  const print = "console.log(JSON.stringify(store.payments.map((m) => m.handler.code)))"
  const code = `import("./src/store.ts").then(({ store }) => ${print})`
  const out = execFileSync(join(api, "node_modules/.bin/tsx"), ["-e", code], {
    cwd: api,
    encoding: "utf8",
  })
  expect(JSON.parse(out)).toEqual(["stripe", "iyzico"])
}, 30_000)
