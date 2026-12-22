import type { CodeRun } from "@openmers/core"
import { readsOrders } from "../code/shopStub"
import { type WorkerLoaderBinding, workerCodeRunner } from "./codeRunner"

// Bundled by `codeRunner.test.ts`: the runner inside a real Worker, one run per request.
export default {
  async fetch(request: Request, env: { LOADER: WorkerLoaderBinding }): Promise<Response> {
    const run = (await request.json()) as Omit<CodeRun, "store">
    return Response.json(await workerCodeRunner(env.LOADER).run({ ...run, store: readsOrders }))
  },
}
