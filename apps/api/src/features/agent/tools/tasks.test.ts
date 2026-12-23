import { admin } from "@openmers/contract"
import { listAgentMessages, listAgentToolCalls } from "@openmers/core"
import { expect, it } from "vitest"
import { rpcAdminRoutes } from "../../../rpc"
import { fakeProvider } from "../__testing__/fakeProvider"
import { NOW, started } from "../__testing__/loopHarness"
import { MAX_STEPS, runLoop, STEP_LIMIT_NOTICE } from "../loop"
import { agentTools } from "./registry"
import { TASKS_TOOL } from "./tasks"

const tools = agentTools(admin, rpcAdminRoutes)
type Calls = { calls: [string, string][] }

async function run(replies: Parameters<typeof fakeProvider>[0]) {
  const { platform, held } = await started("build it")
  const { provider, requests } = fakeProvider(replies)
  const invoke = async () => ({})
  const deps = { platform, provider, tools, invoke, effort: "low" as const, now: () => NOW }
  await runLoop({ ...deps, publish: () => {} }, held)
  const last = (await listAgentMessages(platform, held.sessionId)).at(-1)?.content
  return { requests, last, calls: await listAgentToolCalls(platform, held.sessionId) }
}

it("keeps the list of parts, offered once the small apps are open", async () => {
  const list = JSON.stringify({ tasks: [{ title: "Reviews", state: "doing" }] })
  const { requests, calls } = await run([
    { calls: [["tools_open", '{"areas":["storeApps"]}']] },
    { calls: [[TASKS_TOOL, list]] },
    { calls: [[TASKS_TOOL, '{"tasks":[]}']] },
    { text: "ok" },
  ])
  const sent = requests.map((r) => (r.tools ?? []).some((t) => t.function.name === TASKS_TOOL))
  expect(sent).toEqual([false, true, true, true])
  expect(calls.map((call) => call.status)).toEqual(["done", "done", "failed"])
})

it("gives a chat that turns to small apps more steps, and no other chat", async () => {
  const steps = (first: string): Calls[] => [
    { calls: [[first, "{}"]] },
    ...Array.from(
      { length: MAX_STEPS + 2 },
      (_, i): Calls => ({ calls: [["channels_list", i % 2 ? "" : "{}"]] }),
    ),
  ]
  const done = { text: "Finished." }
  const build = await run([...steps("storeApps_list"), done])
  expect(build.last).toMatchObject({ content: "Finished." })
  const other = await run([...steps("channels_list"), done])
  expect(other.last).toMatchObject({ content: STEP_LIMIT_NOTICE })
})
