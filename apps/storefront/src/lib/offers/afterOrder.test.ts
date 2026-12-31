import { expect, it, vi } from "vitest"
import type { ShopClient, ShopVisitor } from "../api"
import { afterOrder } from "./afterOrder"
import { discounted } from "./discounted"

const place = { lang: "tr", defaultLang: "en" }
const visitor = { responseCookies: ["om_c=1"] } as unknown as ShopVisitor
const item = { offer: { id: "off_1" }, step: 1, until: 1 }

function setup(answer: () => Promise<unknown>, after: () => Promise<unknown>) {
  const offers = { answer: vi.fn(answer), after: vi.fn(after) }
  const form = new FormData()
  for (const [name, value] of [
    ["offer", "off_1"],
    ["step", "0"],
    ["variant", "var_1"],
    ["take", "1"],
  ] as const) {
    form.set(name, value)
  }
  const run = (posted: FormData | null = form) =>
    afterOrder({ offers } as unknown as ShopClient, visitor, { token: "otk_1" }, posted, place)
  return { offers, form, run }
}

it("goes to the payment once something was taken and nothing is left to answer", async () => {
  const { offers, run } = setup(
    async () => ({ item: null, accepted: 1 }),
    async () => null,
  )
  const result = await run()
  if (!("response" in result)) throw new Error("expected a redirect")
  expect(result.response.headers.get("location")).toBe("/tr/checkout")
  expect(result.response.headers.get("set-cookie")).toContain("om_c=1")
  expect(offers.answer).toHaveBeenCalledWith({
    token: "otk_1",
    id: "off_1",
    step: 0,
    variant: "var_1",
  })
})

it("stays on the order for the next offer, after a no and when it could not be added", async () => {
  const next = setup(
    async () => ({ item, accepted: 1 }),
    async () => null,
  )
  next.form.set("take", "0")
  expect(await next.run()).toMatchObject({ after: { item } })
  expect(next.offers.answer).toHaveBeenCalledWith(expect.objectContaining({ variant: undefined }))

  const refused = setup(
    () => Promise.reject(new Error("sold out")),
    async () => ({ item, accepted: 0 }),
  )
  expect(await refused.run()).toMatchObject({ after: { item, failed: true } })

  // the order opens even when what is offered cannot be read
  const down = setup(
    async () => null,
    () => Promise.reject(new Error("down")),
  )
  expect(await down.run(null)).toMatchObject({ after: null })
})

it("takes an amount off only in the shop's own currency", () => {
  const off = { discount: "amount", bp: 1000, amount: 300 } as const
  expect(discounted(off, 1000, "TRY", "TRY")).toBe(700)
  expect(discounted(off, 1000, "EUR", "TRY")).toBe(1000)
  expect(discounted({ ...off, discount: "percent" }, 999, "EUR", "TRY")).toBe(899)
})
