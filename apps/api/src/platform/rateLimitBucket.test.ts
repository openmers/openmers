import { expect, it } from "vitest"
import { routeGroup } from "../middleware/rateLimit"
import { rateLimitBucket } from "./rateLimitBucket"

it("gives public catalog reads their own, larger budget and keeps search strict", () => {
  const bucket = (path: string) => rateLimitBucket(`main:${routeGroup(path)}:203.0.113.7`)
  expect(bucket("/api/catalog/menu")).toBe("catalog")
  expect(bucket("/api/catalog/product")).toBe("catalog")
  expect(bucket("/rpc/shop/reviews/list")).toBe("catalog")
  expect(bucket("/rpc/shop/reviews/submit")).toBe("general")
  expect(bucket("/api/catalog/search")).toBe("strict")
  expect(bucket("/rpc/shop/cart/get")).toBe("general")
  expect(bucket("/rpc/shop/checkout/reserve")).toBe("strict")
})
