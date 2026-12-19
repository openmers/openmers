import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { renderHook, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { ApiFail, me, mockApi } from "../../test/http"
import { useShippingOptions } from "./useShippingOptions"

afterEach(() => vi.unstubAllGlobals())

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

const zones = [{ id: "zon_1", name: "EU" }]
const items = [{ id: "txc_1", name: "Standard" }]
const locations = [
  { publicId: "loc_1", name: "Shop", pickupEnabled: true },
  { publicId: "loc_2", name: "Warehouse", pickupEnabled: false },
]
const fail = () => {
  throw new ApiFail("INTERNAL", 500)
}

describe("useShippingOptions", () => {
  it("keeps only pickup-enabled locations when both lists load", async () => {
    mockApi({
      "admin.me": me(["products:read", "stock:read"]),
      "admin.tax.categories.list": () => ({ zones, items }),
      "admin.stock.locations.list": () => locations,
    })
    const { result } = renderHook(() => useShippingOptions(), { wrapper })
    await waitFor(() => expect(result.current.pickupLocations).toBeDefined())
    await waitFor(() => expect(result.current.zones).toEqual(zones))
    expect(result.current.taxCategories).toEqual(items)
    expect(result.current.pickupLocations?.map((l) => l.publicId)).toEqual(["loc_1"])
    expect(result.current.loadFailed).toBe(false)
  })

  it("leaves zones and tax categories undefined without products:read", async () => {
    const api = mockApi({
      "admin.me": me(["stock:read"]),
      "admin.tax.categories.list": () => ({ zones, items }),
      "admin.stock.locations.list": () => locations,
    })
    const { result } = renderHook(() => useShippingOptions(), { wrapper })
    await waitFor(() => expect(result.current.pickupLocations).toHaveLength(1))
    expect(result.current.zones).toBeUndefined()
    expect(result.current.taxCategories).toBeUndefined()
    expect(api.callsTo("admin.tax.categories.list")).toHaveLength(0)
  })

  it("leaves pickup locations undefined without stock:read", async () => {
    const api = mockApi({
      "admin.me": me(["products:read"]),
      "admin.tax.categories.list": () => ({ zones, items }),
      "admin.stock.locations.list": () => locations,
    })
    const { result } = renderHook(() => useShippingOptions(), { wrapper })
    await waitFor(() => expect(result.current.zones).toEqual(zones))
    expect(result.current.pickupLocations).toBeUndefined()
    expect(api.callsTo("admin.stock.locations.list")).toHaveLength(0)
  })

  it.each([
    ["tax", { "admin.tax.categories.list": fail, "admin.stock.locations.list": () => [] }],
    [
      "stock",
      { "admin.tax.categories.list": () => ({ zones, items }), "admin.stock.locations.list": fail },
    ],
  ])("reports loadFailed when the %s list errors", async (_, handlers) => {
    mockApi({ "admin.me": me(["products:read", "stock:read"]), ...handlers })
    const { result } = renderHook(() => useShippingOptions(), { wrapper })
    await waitFor(() => expect(result.current.loadFailed).toBe(true))
  })
})
