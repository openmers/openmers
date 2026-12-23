import { waitFor } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { me, mockApi } from "../test/http"
import { renderApp } from "../test/renderApp"
import { screenReads } from "./firstReads"
import { navItems } from "./nav"

afterEach(() => vi.unstubAllGlobals())

const all = navItems.flatMap((item) => [item, ...(item.children ?? [])])
const permissions = [...new Set(all.flatMap((item) => item.permission ?? []))]

it.each(Object.keys(screenReads))("%s shows the data asked for ahead of it", async (path) => {
  const { calls } = mockApi({ "admin.me": me(permissions) })
  const { router } = renderApp(path)
  const cache = router.options.context.queryClient.getQueryCache()

  await waitFor(() => {
    expect(calls.length).toBeGreaterThan(1)
    const unread = cache.getAll().filter((query) => query.getObserversCount() === 0)
    expect(unread.map((query) => query.queryKey)).toEqual([])
  })
})

it("asks nothing for a screen the role does not open", async () => {
  const { calls } = mockApi({ "admin.me": me(["orders:read"]) })
  const { findByText } = renderApp("/products")

  await findByText(/Your role does not include Products/)
  expect(calls.map((call) => call.path)).not.toContain("admin.products.list")
})

it("starts an order's parts together with the order", async () => {
  const { calls } = mockApi({
    "admin.me": me(permissions),
    "admin.orders.get": () => new Promise(() => {}),
  })
  renderApp("/orders/ord_1")

  await waitFor(() => {
    const asked = calls.map((call) => call.path)
    expect(asked).toEqual(
      expect.arrayContaining(["admin.orders.get", "admin.fulfillments.list", "admin.orders.steps"]),
    )
  })
})
