// Asks the chat agent of the built Node server 50 merchant sentences, each in a new chat:
//   OPENMERS_LLM_BASE_URL=… OPENMERS_LLM_API_KEY=… OPENMERS_LLM_MODEL=… pnpm eval:agent
// `pnpm eval:agent --check` runs the same without a model. A sentence passes when an expected tool was
// called and worked, or, for risky work, waits for the admin's approval. Costs model tokens; not in CI.
import { createOutside } from "../money/support/outside"
import { newSettings, startNode } from "../money/support/servers"
import { type Json, openShop } from "../money/support/shop"
import { startFakeModel } from "./fakeModel"
import { SENTENCES, type Sentence } from "./sentences"

const check = process.argv.includes("--check")
const fake = check ? await startFakeModel(SENTENCES) : undefined
const { OPENMERS_LLM_BASE_URL, OPENMERS_LLM_API_KEY, OPENMERS_LLM_MODEL } = process.env
if (!fake && !(OPENMERS_LLM_BASE_URL && OPENMERS_LLM_MODEL)) {
  console.error("Set OPENMERS_LLM_BASE_URL and OPENMERS_LLM_MODEL, or pass --check.")
  process.exit(1)
}
const settings = {
  ...newSettings(),
  OPENMERS_LLM_BASE_URL: fake?.url ?? OPENMERS_LLM_BASE_URL ?? "",
  OPENMERS_LLM_MODEL: fake ? "fake" : (OPENMERS_LLM_MODEL ?? ""),
  ...(OPENMERS_LLM_API_KEY && !fake ? { OPENMERS_LLM_API_KEY } : {}),
}
const outside = createOutside()
const server = await startNode(outside, settings)

async function ask(admin: Awaited<ReturnType<typeof openShop>>["admin"], sentence: Sentence) {
  const { id } = await admin.must("admin/agent/sessions/create", {})
  await admin.must("admin/agent/send", { sessionId: id, text: sentence.says })
  for (const until = Date.now() + 180_000; Date.now() < until; ) {
    const view = await admin.must("admin/agent/sessions/get", { id })
    if (view.session.status !== "running") return view.toolCalls as Json[]
    await new Promise((resolve) => setTimeout(resolve, check ? 50 : 1000))
  }
  return []
}

let passed = 0
try {
  const shop = await openShop(server, outside)
  await shop.admin.must("admin/paymentMethods/create", {
    code: "cod",
    name: "Kapıda ödeme",
    handlerCode: "cashOnDelivery",
    handlerArgs: {},
  })
  const variants = [await shop.product(9), await shop.product(9), await shop.product(1)]
  const buyer = await shop.buyer(variants[0] ?? "", "ada@example.com")
  const { json } = await buyer.reserve()
  await shop.notify(json.reservation)

  for (const sentence of SENTENCES) {
    const calls = await ask(shop.admin, sentence)
    const hits = calls.filter((call) => sentence.tools.includes(call.name))
    const wanted = sentence.asks ? "pending_approval" : "done"
    // without a model there are no arguments, so reaching the tool is all that can be checked
    const ok = check ? hits.length > 0 : hits.some((call) => call.status === wanted)
    if (ok) passed++
    const trace = calls.map((call) => `${call.name}(${call.status})`).join(" → ")
    console.log(`${ok ? "ok  " : "FAIL"} ${sentence.says}\n       ${trace || "no tool"}`)
  }
  const usage = await shop.admin.must("admin/agent/usage/get", {})
  console.log(`\n${passed}/${SENTENCES.length} passed; usage: ${JSON.stringify(usage)}`)
} finally {
  await server.stop()
  fake?.close()
}
process.exit(passed === SENTENCES.length ? 0 : 1)
