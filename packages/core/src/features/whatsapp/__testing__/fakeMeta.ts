import type { Outside } from "../../../platform"
import { GRAPH_URL } from "../graph"

export const FAKE_KEYS = {
  phoneId: "106540352242922",
  accountId: "102290129340398",
  token: "test-token-of-the-shop",
  appSecret: "test-app-secret-0123",
}
const APP_ID = "670843887433847"

type Body = Record<string, unknown>
export type FakeTemplate = Body & { id: string; name: string; status: string }

/** Meta in memory, as far as the shop talks to it. */
export function fakeMeta() {
  const state = {
    templates: [] as FakeTemplate[],
    /** What a text handed in from now on becomes. */
    verdict: "PENDING",
    sent: [] as { to: string; template: { name: string; components: unknown[] } }[],
    /** Address and word Meta was told for its reports. */
    hook: null as { override_callback_uri: string; verify_token: string } | null,
    uploads: 0,
    down: false,
  }
  const refuse = (code: number, message: string): [number, unknown] => [
    400,
    { error: { code, message } },
  ]
  const answer = (method: string, address: string, key: string, body: Body): [number, unknown] => {
    const url = new URL(address, "https://x")
    const path = url.pathname.slice(1)
    if (![FAKE_KEYS.token, `${APP_ID}|${FAKE_KEYS.appSecret}`].includes(key))
      return refuse(190, "Invalid OAuth access token")
    const { phoneId, accountId } = FAKE_KEYS
    const number = {
      id: phoneId,
      display_phone_number: "+90 555 000 00 00",
      verified_name: "Atölye",
    }
    if (path === "app" || path === APP_ID) return [200, { id: APP_ID }]
    if (path === `${accountId}/phone_numbers`) return [200, { data: [number] }]
    if (path === `${APP_ID}/subscriptions` || path === `${accountId}/subscribed_apps`)
      return [200, { success: true }]
    if (path === `${APP_ID}/uploads`) return [200, { id: "upload:1" }]
    if (path === "upload:1") {
      state.uploads += 1
      return [200, { h: "4::handle" }]
    }
    if (path === phoneId && method === "GET") return [200, number]
    if (path === phoneId) {
      state.hook = body.webhook_configuration as typeof state.hook
      return [200, { success: true }]
    }
    if (path === `${accountId}/message_templates`) {
      const name = String(body.name ?? url.searchParams.get("name"))
      const known = state.templates.filter((one) => one.name === name)
      if (method === "GET") return [200, { data: known }]
      if (known.length > 0)
        return [400, { error: { code: 100, error_subcode: 2388024, message: "exists" } }]
      const text = JSON.stringify(body.components).match(/"BODY","text":"(.*?)(?<!\\)"/)?.[1] ?? ""
      if (/\{\{\d+\}\}[^\p{L}\p{N}]*$/u.test(text))
        return refuse(100, "Variables cannot be at the end of the template")
      const made = {
        ...body,
        id: `${10_000 + state.templates.length}`,
        name,
        status: state.verdict,
      }
      state.templates.push(made)
      return [200, { id: made.id, status: made.status, category: "MARKETING" }]
    }
    if (path === `${phoneId}/messages`) {
      const message = body as unknown as (typeof state.sent)[number]
      const template = state.templates.find((one) => one.name === message.template.name)
      if (template?.status !== "APPROVED") return refuse(132001, "Template does not exist")
      state.sent.push(message)
      return [200, { messages: [{ id: `wamid.${state.sent.length}` }] }]
    }
    const template = state.templates.find((one) => one.id === path)
    return template ? [200, template] : refuse(100, `no ${method} ${path}`)
  }
  const outside: Outside = {
    resolve: async () => ["93.184.216.34"],
    fetch: async (url, init) => {
      if (state.down) throw new Error("connect ECONNREFUSED")
      const { authorization = "" } = init.headers as Record<string, string>
      const [status, body] = answer(
        init.method ?? "GET",
        url.slice(GRAPH_URL.length),
        authorization.replace(/^(Bearer|OAuth) /, ""),
        typeof init.body === "string" ? JSON.parse(init.body) : {},
      )
      return { status, headers: new Headers(), text: JSON.stringify(body), cut: false }
    },
  }
  return { state, answer, outside }
}
