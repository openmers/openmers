import type { Outside } from "../../../platform"

export const FAKE_URL = "https://wa.example"
export const FAKE_KEY = "owa_test_key"

type Hook = { id: string; url: string; secret: string }
/** A code to look at; it leads to the docs. */
const CODE =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAIQAAACEAQMAAABrihHkAAAABlBMVEUAAAD///+l2Z/dAAAAAnRSTlP//8i138cAAAAJcEhZcwAACxIAAAsSAdLdfvwAAADqSURBVEiJxdSxDQMxDENRbvD335IbMKB8SIB0kYu4El5xJ9uUle+lP4skHAfRci0kyFhMuReBlWBaXolsaZq8k7TSpSRArHL2Ioln6XMXv8tZgE+1FTUBNA2yvRdXe4Gao7sQYyOedrei6TJJ2XuJmqbpz2Yv9MTP9ensdC0EN1F6f3khoplsOE8a1pLQM3MPjRvRZJLe4kzcTugmNWHonvciuzX9gy8kHZSmcwZmLV3PGxBdiGbSOi59abMW+pw1A24u2YumNzw7vhR68n1u70Ruh5257CVBiqdP70XzhtBUuVewle/1X3kBeELL5WDCzckAAAAASUVORK5CYII="
export type FakeMessage = { chatId: string; text?: string; url?: string; caption?: string }

/** An OpenWA server in memory, as far as the shop talks to it. */
export function fakeWhatsapp() {
  const state = {
    status: "gone" as "gone" | "created" | "qr_ready" | "ready",
    name: "",
    hooks: [] as Hook[],
    sent: [] as FakeMessage[],
    /** Digits nobody uses WhatsApp with. */
    unknown: new Set<string>(),
    down: false,
  }
  const answer = (
    method: string,
    path: string,
    body: Record<string, string>,
  ): [number, unknown] => {
    const session = {
      id: "s1",
      name: state.name,
      status: state.status,
      phone: null as string | null,
    }
    if (state.status === "ready") session.phone = "905550000000"
    if (path === "/sessions" && method === "GET")
      return [200, state.status === "gone" ? [] : [session]]
    if (path === "/sessions") {
      Object.assign(state, { status: "created", name: body.name })
      return [201, { ...session, name: state.name, status: "created" }]
    }
    if (state.status === "gone") return [404, { message: "Session not found" }]
    const rest = path.replace("/sessions/s1", "")
    if (rest === "" && method === "GET") return [200, session]
    if (rest === "" || rest === "/logout") {
      state.status = "gone"
      return [200, {}]
    }
    if (rest === "/start") {
      if (state.status === "created") state.status = "qr_ready"
      return [201, session]
    }
    if (rest === "/qr") return [200, { qrCode: CODE, status: state.status }]
    if (rest === "/webhooks" && method === "GET") return [200, state.hooks]
    if (rest === "/webhooks") {
      state.hooks.push({ id: `h${state.hooks.length}`, ...body } as unknown as Hook)
      return [201, state.hooks.at(-1)]
    }
    const checked = rest.match(/^\/contacts\/check\/(\d+)$/)?.[1]
    if (checked) return [200, { exists: !state.unknown.has(checked), whatsappId: null }]
    if (rest === "/contacts/77%40lid/phone") return [200, { phone: "905551110001" }]
    if (rest.startsWith("/messages/")) {
      if (state.status !== "ready") return [409, { message: "Session is not ready" }]
      state.sent.push(body as unknown as FakeMessage)
      return [201, { messageId: `m${state.sent.length}`, timestamp: 1 }]
    }
    return [404, { message: `no ${method} ${path}` }]
  }
  const outside: Outside = {
    resolve: async () => ["93.184.216.34"],
    fetch: async (url, init) => {
      if (state.down) throw new Error("connect ECONNREFUSED")
      const { "x-api-key": key } = init.headers as Record<string, string>
      const [status, body] =
        key === FAKE_KEY
          ? answer(
              init.method ?? "GET",
              url.replace(`${FAKE_URL}/api`, ""),
              JSON.parse(String(init.body ?? "{}")),
            )
          : [401, { message: "Invalid API key" }]
      return { status, headers: new Headers(), text: JSON.stringify(body), cut: false }
    },
  }
  return { state, answer, outside }
}
