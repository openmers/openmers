import { expect, it } from "vitest"
import { smsText } from "./texts"

it("names the shop and links the parcel", () => {
  const order = { number: "1001", carrier: "Aras Kargo", trackingNumber: "12" }
  expect(smsText("order_shipped", "tr", "Kahve", order)).toBe(
    "Kahve: 1001 numaralı siparişiniz kargoya verildi. Aras Kargo 12",
  )
  expect(smsText("order_shipped", "en", null, { ...order, trackingUrl: "https://a.test/12" })).toBe(
    "Your order 1001 is on its way. Aras Kargo https://a.test/12",
  )
  expect(smsText("order_shipped", "en", " ", { number: "7" })).toBe("Your order 7 is on its way.")
})
