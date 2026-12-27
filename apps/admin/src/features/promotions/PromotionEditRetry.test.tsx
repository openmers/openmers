import { toast } from "@openmers/ui"
import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { ApiFail, me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => {
  vi.unstubAllGlobals()
  toast.dismiss()
})

const promotion = {
  publicId: "prm_1",
  name: "Summer sale",
  version: 3,
  startsAt: null,
  endsAt: null,
  enabled: true,
  priority: 5,
  couponCode: null,
  uniqueCodes: false,
  usageLimit: null,
  perCustomerLimit: null,
  used: 0,
  conditions: [],
  actions: [{ code: "shippingPercent", args: { bp: 1000 } }],
  stackable: false,
  combinesWith: null,
  applyToContract: false,
  tags: [],
  channelIds: ["chn_main"],
  createdAt: 0,
  updatedAt: 0,
}

const channel = (id: string, code: string) => ({
  id,
  code,
  defaultCurrency: "USD",
  defaultLang: "en",
  isDefault: code === "main",
})

it("retries with the version the committed update returned after setChannels failed", async () => {
  let channelCalls = 0
  const api = mockApi({
    "admin.promotions.codes": () => ({ items: [], total: 0, used: 0, nextCursor: null }),
    "admin.me": me(["promotions:read", "promotions:write", "channels:read"]),
    "admin.channels.list": () => [channel("chn_main", "main"), channel("chn_other", "other")],
    "admin.promotions.get": () => promotion,
    "admin.promotions.update": () => ({ ok: true, publicId: "prm_1", version: 4 }),
    "admin.promotions.setChannels": () => {
      if (channelCalls++ === 0) throw new ApiFail("INTERNAL", 500)
      return { ok: true, publicId: "prm_1", channelIds: ["chn_main", "chn_other"] }
    },
  })
  renderApp("/promotions/prm_1?embedded=1")
  const user = userEvent.setup()

  await user.click(await screen.findByRole("checkbox", { name: "other" }))
  await user.click(screen.getByRole("button", { name: "Save" }))
  await waitFor(() => expect(api.callsTo("admin.promotions.setChannels")).toHaveLength(1))
  await user.click(screen.getByRole("button", { name: "Save" }))

  expect(await screen.findByText("Promotion saved")).toBeInTheDocument()
  expect(api.callsTo("admin.promotions.update")[1]?.input).toMatchObject({ version: 4 })
})
