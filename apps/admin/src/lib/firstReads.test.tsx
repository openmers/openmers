import { waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { me, mockApi } from "../test/http"
import { renderApp } from "../test/renderApp"
import { navItems } from "./nav"
import { screenReads } from "./screenReads"

afterEach(() => vi.unstubAllGlobals())

const all = navItems.flatMap((item) => [item, ...(item.children ?? [])])
const permissions = [...new Set(all.flatMap((item) => item.permission ?? [])), "settings:read"]

it.each(Object.keys(screenReads))("%s shows the data asked for ahead of it", async (path) => {
  const { calls } = mockApi({
    "admin.me": me(permissions),
    // Their second read belongs to a part that shows once the first one is there.
    "admin.agent.drafts.list": () => ({ items: [] }),
    "admin.backInStock.settings.get": () => ({ enabled: true }),
  })
  const { router } = renderApp(path)
  const cache = router.options.context.queryClient.getQueryCache()

  await waitFor(() => {
    expect(calls.length).toBeGreaterThan(1)
    const unread = cache.getAll().filter((query) => query.getObserversCount() === 0)
    expect(unread.map((query) => query.queryKey)).toEqual([])
  })
})

it("knows what every screen of the menu asks for", () => {
  // These read by today's date; the others are all listed.
  const byDate = ["/home", "/marketing", "/reports"]
  const missing = all.map(({ to }) => to).filter((to) => !byDate.includes(to) && !screenReads[to])
  expect(missing).toEqual([])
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

it("loads a record once the pointer rests on its row", async () => {
  const { calls } = mockApi({
    "admin.me": me(permissions),
    "admin.products.list": () => ({
      items: [{ publicId: "prod_1", name: "Mug", slug: "mug", status: "active", updatedAt: 0 }],
      nextCursor: null,
    }),
  })
  const { findByText } = renderApp("/products")
  const name = await findByText("Mug")

  expect(calls.map((call) => call.path)).not.toContain("admin.products.get")
  await userEvent.hover(name)
  await waitFor(() =>
    expect(calls.find((call) => call.path === "admin.products.get")?.input).toEqual({
      publicId: "prod_1",
    }),
  )
})
