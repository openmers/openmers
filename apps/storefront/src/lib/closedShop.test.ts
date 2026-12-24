import { afterEach, expect, it, vi } from "vitest"

const lock = {
  open: vi.fn(async ({ password }: { password: string }) => ({
    pass: password === "right" ? "p1" : null,
  })),
  check: vi.fn(async ({ pass }: { pass: string }) => ({ ok: pass === "p1" })),
}
vi.mock("./api", () => ({ createShopApi: () => ({ lock }) }))

const { closedAnswer, staysOpen } = await import("./closedShop")

afterEach(() => vi.clearAllMocks())

const info = { langs: ["en", "tr"], closed: { message: "Soon", password: true } } as never

async function visit(path: string, init: RequestInit = {}, shop = info) {
  const context = { request: new Request(`https://shop.test${path}`, init), locals: {} as never }
  const show = async () => new Response("closed page", { status: 503 })
  const answer = await closedAnswer(context as never, shop, show)
  return { answer, locals: context.locals as { closed?: { to: string; wrong: boolean } } }
}
const post = (body: Record<string, string>) => ({ method: "POST", body: new URLSearchParams(body) })

it("keeps the pages of earlier customers open", () => {
  expect(staysOpen("/order", ["tr"])).toBe(true)
  expect(staysOpen("/tr/account/reset", ["tr"])).toBe(true)
  expect(staysOpen("/order/x", ["tr"])).toBe(false)
  expect(staysOpen("/checkout", ["tr"])).toBe(false)
})

it("shows the closed page in place, and refuses everything else", async () => {
  const page = await visit("/products/pen?variant=1")
  expect(page.answer?.status).toBe(503)
  expect(page.locals.closed).toMatchObject({ to: "/products/pen?variant=1", wrong: false })
  expect(await (await visit("/feed.xml")).answer?.text()).toBe("Store closed")
  expect((await visit("/cart", post({ action: "add" }))).answer?.status).toBe(503)
  expect((await visit("/order?token=x")).answer).toBeNull()
  expect((await visit("/", {}, { langs: [], closed: null } as never)).answer).toBeNull()
})

it("lets in who has a pass", async () => {
  expect((await visit("/", { headers: { cookie: "a=b; om_pass=p1" } })).answer).toBeNull()
  expect((await visit("/", { headers: { cookie: "om_pass=old" } })).answer?.status).toBe(503)
})

it("trades the password for a pass and returns to the page, never to another site", async () => {
  const right = (await visit("/store-closed", post({ password: "right", to: "//evil.test/x" })))
    .answer
  expect(right?.status).toBe(303)
  expect(right?.headers.get("location")).toBe("/evil.test/x")
  expect(right?.headers.get("set-cookie")).toMatch(/^om_pass=p1; Path=\/; .*HttpOnly.*Secure$/)
  const wrong = (await visit("/store-closed", post({ password: "no", to: "/cart" }))).answer
  expect(wrong?.headers.get("location")).toBe("/store-closed?wrong=1&to=%2Fcart")
  expect((await visit("/store-closed?wrong=1&to=%2Fcart")).locals.closed).toMatchObject({
    to: "/cart",
    wrong: true,
  })
})
