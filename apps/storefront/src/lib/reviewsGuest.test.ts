import { expect, it, vi } from "vitest"
import type { ShopClient } from "./api"
import { requestClient } from "./requestHost"
import { loadProductReviews } from "./reviews"

it("does not ask the API about a visitor without a session cookie", async () => {
  const me = vi.fn(async () => ({}))
  const page = { items: [], nextCursor: null, summary: { count: 0, average: null, histogram: [] } }
  const client = { reviews: { list: async () => page }, account: { me } } as unknown as ShopClient
  const load = (cookie: string) =>
    requestClient.run({ cookie }, () => loadProductReviews(client, "prd_1", undefined, "en"))

  expect((await load("om_cart=c"))?.signedIn).toBe(false)
  expect(me).not.toHaveBeenCalled()
  expect((await load("om_cart=c; om_s=token"))?.signedIn).toBe(true)
})
