import { describe, expect, it } from "vitest"
import { mapSearchResults } from "./globalSearchResults"

describe("mapSearchResults", () => {
  it("keeps products, orders and customers in order with labels and details", () => {
    const results = mapSearchResults({
      products: [{ publicId: "p1", name: "Lamp", slug: "lamp" }],
      orders: [{ id: "o1", number: "1001", state: "placed" }],
      customers: [{ id: "c1", email: "jane@example.com", firstName: "Jane", lastName: "Doe" }],
    })

    expect(results).toEqual([
      {
        kind: "product",
        group: "Products",
        id: "p1",
        label: "Lamp",
        detail: "lamp",
        productId: "p1",
      },
      {
        kind: "order",
        group: "Orders",
        id: "o1",
        label: "1001",
        detail: "placed",
        orderId: "o1",
      },
      {
        kind: "customer",
        group: "Customers",
        id: "c1",
        label: "Jane Doe",
        detail: "jane@example.com",
        customerId: "c1",
      },
    ])
  })

  it("falls back to the e-mail when a customer has no name", () => {
    const [customer] = mapSearchResults({
      customers: [{ id: "c1", email: "jane@example.com", firstName: null, lastName: null }],
    })

    expect(customer).toMatchObject({ label: "jane@example.com", detail: "" })
  })

  it("returns an empty list when no source has results", () => {
    expect(mapSearchResults({})).toEqual([])
  })
})
