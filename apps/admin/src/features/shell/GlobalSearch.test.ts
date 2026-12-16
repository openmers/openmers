import { describe, expect, it } from "vitest"
import { mapSearchResults } from "./globalSearchResults"

describe("mapSearchResults", () => {
  it("keeps products, orders, customers, collections and pages in order with labels and details", () => {
    const results = mapSearchResults({
      products: [{ publicId: "p1", name: "Lamp", slug: "lamp" }],
      orders: [{ id: "o1", number: "1001", state: "placed" }],
      customers: [{ id: "c1", email: "jane@example.com", firstName: "Jane", lastName: "Doe" }],
      collections: [{ publicId: "col1", name: "Lighting", slug: "lighting" }],
      pages: [{ publicId: "pg1", title: "About", slug: "about" }],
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
      {
        kind: "collection",
        group: "Collections",
        id: "col1",
        label: "Lighting",
        detail: "lighting",
        collectionId: "col1",
      },
      {
        kind: "page",
        group: "Pages",
        id: "pg1",
        label: "About",
        detail: "about",
        pageId: "pg1",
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
