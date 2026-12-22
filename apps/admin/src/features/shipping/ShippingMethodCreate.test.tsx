import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

async function create(zones: { id: string; name: string }[]) {
  const api = mockApi({
    "admin.me": me(["settings:read", "settings:write", "products:read", "channels:read"]),
    "admin.channels.list": () => [
      {
        id: "chn_main",
        code: "main",
        defaultCurrency: "USD",
        currencies: ["USD"],
        defaultLang: "en",
        isDefault: true,
      },
    ],
    "admin.tax.categories.list": () => ({ items: [], zones }),
    "admin.shippingMethods.create": () => ({ publicId: "shm_1" }),
    "admin.shippingMethods.get": () => null,
  })
  const user = userEvent.setup()
  renderApp("/settings/shipping/new?embedded=1")
  await waitFor(() => expect(api.callsTo("admin.tax.categories.list")).toHaveLength(1))
  await user.type(await screen.findByLabelText("Name"), "Standard")
  await user.type(await screen.findByLabelText("Amount (USD)"), "7")
  await user.click(screen.getByRole("button", { name: "Create" }))
  await waitFor(() => expect(api.callsTo("admin.shippingMethods.create")).toHaveLength(1))
  return api.callsTo("admin.shippingMethods.create")[0]?.input
}

it("starts with the only zone of a new shop", async () => {
  expect(await create([{ id: "zon_tr", name: "TR" }])).toMatchObject({ zoneId: "zon_tr" })
})

it("leaves the zone open when there are several", async () => {
  const input = await create([
    { id: "zon_tr", name: "TR" },
    { id: "zon_eu", name: "EU" },
  ])
  expect(input).toMatchObject({ zoneId: null })
})
