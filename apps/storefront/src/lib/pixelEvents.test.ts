import { describe, expect, it } from "vitest"
import { type BrowserEvent, googleEvent, metaEvent, sharedUrl } from "./pixelEvents"

const bought: BrowserEvent = {
  name: "checkout_completed",
  data: {
    order: "2026-000042",
    currency: "USD",
    total: 25.5,
    items: [{ id: "PEN-1", name: "Pen", price: 12.75, quantity: 2 }],
  },
}

describe("pixel events", () => {
  it("never hands on an order's token, and says that the page has one", () => {
    expect(sharedUrl("https://shop.test/order?token=otk_1&status=order_placed#x")).toEqual({
      url: "https://shop.test/order",
      hidden: true,
    })
    expect(sharedUrl("https://shop.test/p/pen?utm_source=mail&variant=v1&next=/a")).toEqual({
      url: "https://shop.test/p/pen?utm_source=mail&variant=v1",
      hidden: false,
    })
  })

  it("names an order the way each service does", () => {
    expect(googleEvent(bought)).toEqual([
      "purchase",
      {
        value: 25.5,
        currency: "USD",
        items: [{ item_id: "PEN-1", item_name: "Pen", price: 12.75, quantity: 2 }],
        transaction_id: "2026-000042",
      },
    ])
    expect(metaEvent(bought)).toEqual([
      "Purchase",
      {
        value: 25.5,
        currency: "USD",
        content_type: "product",
        content_ids: ["PEN-1"],
        order_id: "2026-000042",
      },
    ])
  })

  it("leaves page views to the Google tag", () => {
    expect(googleEvent({ name: "page_viewed", data: {} })).toBeNull()
    expect(metaEvent({ name: "page_viewed", data: {} })).toEqual(["PageView", {}])
  })
})
