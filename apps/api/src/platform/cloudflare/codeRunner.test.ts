import { fileURLToPath } from "node:url"
import { startLoaderWorker } from "@openmers/test-utils"
import { build } from "esbuild"
import { afterAll, beforeAll, describe } from "vitest"
import { codeRunnerCases } from "../code/codeRunnerCases"

// A busy loop is not tried here: the local runtime ignores the CPU limit that ends it on Cloudflare.
describe("code runner on Workers", () => {
  let worker: Awaited<ReturnType<typeof startLoaderWorker>>
  beforeAll(async () => {
    const bundle = await build({
      entryPoints: [fileURLToPath(new URL("./codeRunner.fixture.ts", import.meta.url))],
      bundle: true,
      write: false,
      format: "esm",
      platform: "neutral",
      external: ["node:*"],
    })
    worker = await startLoaderWorker(bundle.outputFiles[0]?.text ?? "")
  })
  afterAll(() => worker.dispose())
  codeRunnerCases(() => ({
    run: async (run) =>
      (await fetch(worker.url, { method: "POST", body: JSON.stringify(run) })).json(),
  }))
})
