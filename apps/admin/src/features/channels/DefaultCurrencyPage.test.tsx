import { toast } from "@openmers/ui"
import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => {
  vi.unstubAllGlobals()
  toast.dismiss()
})

const channel = {
  id: "chn_main",
  code: "main",
  type: "b2c",
  statementName: "Shop",
  syncPrices: false,
  defaultCurrency: "USD",
  defaultLang: "en",
  isDefault: true,
  currencies: ["USD", "TRY"],
  langs: ["en"],
  unpublishedLangs: [],
  timezone: "UTC",
  version: 3,
  domains: [],
}

const plan = {
  from: "USD",
  to: "TRY",
  rate: 40,
  rateDay: "2026-12-25",
  needsRate: true,
  version: 3,
  priceList: { id: "pl_1", name: "Lira list", follows: false },
  missing: { count: 1, items: [{ productId: "prd_1", name: "Blue mug", sku: "MUG" }] },
  items: [
    {
      kind: "shipping",
      id: "shm_1",
      name: "Standard",
      before: [500],
      after: [20000],
      typed: false,
      shared: false,
    },
  ],
  otherLists: [],
  removal: { markets: ["World"], giftCards: 0, storeCredits: 0 },
}

function open(preview: object) {
  const api = mockApi({
    "admin.me": me(["channels:read", "channels:write"]),
    "admin.channels.get": () => channel,
    "admin.channels.previewCurrency": () => preview,
    "admin.channels.changeCurrency": () => ({ ok: true, id: "chn_main", version: 4 }),
  })
  renderApp("/settings/channels/chn_main/currency?embedded=1")
  return api
}

describe("Changing the default currency", () => {
  it("shows what changes, and changes it after a yes", async () => {
    const api = open(plan)
    const user = userEvent.setup()
    expect(await screen.findByText("Blue mug")).toBeInTheDocument()
    expect(screen.getByText("$5.00")).toBeInTheDocument()
    expect(screen.getByText(/200\.00/)).toBeInTheDocument()
    await user.click(screen.getByRole("switch", { name: "Stop selling in USD" }))
    expect(screen.getByText(/World/)).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Change to TRY" }))
    expect(api.callsTo("admin.channels.changeCurrency")).toHaveLength(0)
    const confirm = await screen.findByRole("alertdialog")
    await user.click(
      [...confirm.querySelectorAll("button")].find(
        (b) => b.textContent === "Change to TRY",
      ) as HTMLButtonElement,
    )
    await vi.waitFor(() =>
      expect(api.callsTo("admin.channels.changeCurrency")[0]?.input).toEqual({
        id: "chn_main",
        version: 3,
        currency: "TRY",
        rate: 40,
        fillPrices: true,
        removeOld: true,
      }),
    )
  })

  it("does not go on without a rate, or while another channel uses an amount", async () => {
    const items = plan.items.map((item) => ({ ...item, after: null, shared: true }))
    open({ ...plan, rate: null, rateDay: null, items })
    expect(await screen.findByText(/another channel too: Standard/)).toBeInTheDocument()
    expect(screen.getByText("Type the rate to see the new amounts.")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Change to TRY" })).toBeDisabled()
  })
})
