import { expect, it } from "vitest"
import { parseManifest } from "./manifest"
import { moreRights } from "./moreRights"

const FILES = ["a.ts", "p.tsx"]
const read = (more: object) =>
  parseManifest(JSON.stringify({ name: "A", functions: { a: { file: "a.ts" } }, ...more }), FILES)

it("finds nothing when a version may do the same or less", () => {
  const full = read({
    permissions: ["orders:read"],
    services: [{ host: "api.example.com", key: "KEY" }],
    buyers: { mail: true, credit: { dailyMax: 100 } },
  })
  expect(moreRights(full, full)).toEqual([])
  expect(moreRights(full, read({}))).toEqual([])
  // a new function visitors may run works with rights the app already has
  const seen = read({ storefront: { product: { file: "p.tsx" }, functions: ["a"] } })
  expect(moreRights(read({}), seen)).toEqual([])
})

it.each([
  [{ permissions: ["orders:write"] }, "orders:write"],
  [{ services: [{ host: "api.example.com" }] }, "sends data to api.example.com"],
  [{ buyers: { orderInfo: true } }, "writes lines on orders"],
  [{ buyers: { mail: true } }, "sends e-mail to buyers"],
  [{ buyers: { credit: { dailyMax: 1 } } }, "gives store credit"],
  [{ checkout: { rule: "a" } }, "may refuse orders"],
  [{ sms: { send: "a" } }, "sends the shop's text messages"],
  [{ storefront: { cart: { file: "p.tsx" } } }, "sees the cart"],
])("names what is new in %j", (more, right) => {
  expect(moreRights(read({}), read(more))).toEqual([right])
})

it("minds a saved key sent to a known host, and a higher limit", () => {
  const before = read({
    services: [{ host: "api.example.com" }],
    buyers: { credit: { dailyMax: 100 } },
  })
  const now = read({
    services: [{ host: "api.example.com", key: "KEY" }],
    buyers: { credit: { dailyMax: 101 } },
  })
  expect(moreRights(before, now)).toEqual([
    "sends data to api.example.com with KEY",
    "gives more store credit",
  ])
})
