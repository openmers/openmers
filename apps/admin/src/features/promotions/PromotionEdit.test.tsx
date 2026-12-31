import { toast } from "@openmers/ui"
import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { $channel } from "../../lib/channel"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => {
  vi.unstubAllGlobals()
  toast.dismiss()
  $channel.set("")
})

const promotion = (version = 3) => ({
  publicId: "prm_1",
  name: "Summer sale",
  version,
  startsAt: null,
  endsAt: null,
  enabled: true,
  priority: 5,
  couponCode: "SUMMER",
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
})

const channels = () => [
  { id: "chn_main", code: "main", defaultCurrency: "USD", defaultLang: "en", isDefault: true },
  {
    id: "chn_other",
    code: "other",
    defaultCurrency: "EUR",
    defaultLang: "de",
    isDefault: false,
  },
]

const WRITE = ["promotions:read", "promotions:write", "channels:read"]

function openCreate(handlers: Record<string, (input: unknown) => unknown>) {
  const api = mockApi({
    "admin.promotions.codes": () => ({ items: [], total: 0, used: 0, nextCursor: null }),
    "admin.me": me(WRITE),
    "admin.channels.list": channels,
    ...handlers,
  })
  renderApp("/promotions/new?embedded=1&kind=custom")
  return { api, user: userEvent.setup() }
}

function openEdit(permissions: string[], handlers: Record<string, (input: unknown) => unknown>) {
  const api = mockApi({
    "admin.promotions.codes": () => ({ items: [], total: 0, used: 0, nextCursor: null }),
    "admin.me": me(permissions),
    "admin.channels.list": channels,
    ...handlers,
  })
  renderApp("/promotions/prm_1?embedded=1")
  return { api, user: userEvent.setup() }
}

async function addSaving(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("radio", { name: /Automatic/ }))
  await user.click(screen.getByRole("combobox", { name: "Add action" }))
  await user.click(await screen.findByRole("option", { name: "Percent off shipping" }))
  await user.type(await screen.findByLabelText("Percent"), "10")
}

describe("PromotionCreate", () => {
  it("submits the structured condition and assigns the selected channel", async () => {
    const { api, user } = openCreate({
      "admin.promotions.create": () => ({ ok: true, publicId: "prm_new", version: 0 }),
      "admin.promotions.setChannels": () => ({ ok: true, publicId: "prm_new", channelIds: [] }),
      "admin.promotions.get": () => ({ ...promotion(0), publicId: "prm_new" }),
    })

    await user.type(await screen.findByLabelText("Name"), "Welcome 10")
    await user.click(screen.getByRole("combobox", { name: "Add condition" }))
    await user.click(await screen.findByRole("option", { name: "Minimum amount" }))
    await user.type(await screen.findByLabelText("Amount (USD)"), "50")
    expect(screen.getByLabelText("Amount (USD)")).toHaveAttribute("maxLength", "16")
    expect(screen.getByLabelText("Name")).toHaveAttribute("maxLength", "200")
    expect(screen.getByLabelText("Coupon code")).toHaveAttribute("maxLength", "64")
    const main = await screen.findByRole("checkbox", { name: "main" })
    await waitFor(() => expect(main).toBeChecked())
    await user.click(screen.getByRole("checkbox", { name: "other" }))
    await addSaving(user)
    await user.click(screen.getByRole("button", { name: "Create" }))

    await waitFor(() => expect(api.callsTo("admin.promotions.create")).toHaveLength(1))
    expect(api.callsTo("admin.promotions.create")[0]?.input).toMatchObject({
      name: "Welcome 10",
      enabled: true,
      priority: 0,
      conditions: [{ code: "minAmount", args: { amount: 5000 } }],
      actions: [{ code: "shippingPercent", args: { bp: 1000 } }],
    })
    await waitFor(() =>
      expect(api.callsTo("admin.promotions.setChannels")[0]?.input).toEqual({
        publicId: "prm_new",
        channelIds: ["chn_main", "chn_other"],
      }),
    )
  })

  it("ticks the active channel by default and keeps the link the API made", async () => {
    $channel.set("main")
    const { api, user } = openCreate({
      "admin.promotions.create": () => ({ ok: true, publicId: "prm_new", version: 0 }),
      "admin.promotions.setChannels": () => ({
        ok: true,
        publicId: "prm_new",
        channelIds: ["chn_main"],
      }),
      "admin.promotions.get": () => ({ ...promotion(0), publicId: "prm_new" }),
    })

    const main = await screen.findByRole("checkbox", { name: "main" })
    await waitFor(() => expect(main).toBeChecked())
    await user.type(await screen.findByLabelText("Name"), "Default channel")
    await addSaving(user)
    await user.click(screen.getByRole("button", { name: "Create" }))

    await waitFor(() => expect(api.callsTo("admin.promotions.get")).not.toHaveLength(0))
    expect(api.callsTo("admin.promotions.setChannels")).toHaveLength(0)
  })

  it("keeps an unticked active channel unticked", async () => {
    $channel.set("main")
    const { api, user } = openCreate({
      "admin.promotions.create": () => ({ ok: true, publicId: "prm_new", version: 0 }),
      "admin.promotions.setChannels": () => ({ ok: true, publicId: "prm_new", channelIds: [] }),
      "admin.promotions.get": () => ({ ...promotion(0), publicId: "prm_new" }),
    })

    const main = await screen.findByRole("checkbox", { name: "main" })
    await waitFor(() => expect(main).toBeChecked())
    await user.click(main)
    await user.type(await screen.findByLabelText("Name"), "No channel")
    await addSaving(user)
    await user.click(screen.getByRole("button", { name: "Create" }))

    await waitFor(() =>
      expect(api.callsTo("admin.promotions.setChannels")[0]?.input).toEqual({
        publicId: "prm_new",
        channelIds: [],
      }),
    )
  })
})

describe("PromotionEdit", () => {
  it("saves the versioned patch and replaces the channel set", async () => {
    const { api, user } = openEdit(WRITE, {
      "admin.promotions.get": () => promotion(3),
      "admin.promotions.update": () => ({ ok: true, publicId: "prm_1", version: 4 }),
      "admin.promotions.setChannels": () => ({
        ok: true,
        publicId: "prm_1",
        channelIds: ["chn_main", "chn_other"],
      }),
    })

    await user.click(await screen.findByRole("checkbox", { name: "other" }))
    await user.click(screen.getByRole("button", { name: "Save" }))

    expect(await screen.findByText("Promotion saved")).toBeInTheDocument()
    expect(api.callsTo("admin.promotions.update")[0]?.input).toMatchObject({
      publicId: "prm_1",
      version: 3,
      patch: { name: "Summer sale", couponCode: "SUMMER", priority: 5 },
    })
    expect(api.callsTo("admin.promotions.setChannels")[0]?.input).toEqual({
      publicId: "prm_1",
      channelIds: ["chn_main", "chn_other"],
    })
  })

  it("does not call setChannels when the channel set is unchanged", async () => {
    const { api, user } = openEdit(WRITE, {
      "admin.promotions.get": () => promotion(3),
      "admin.promotions.update": () => ({ ok: true, publicId: "prm_1", version: 4 }),
    })

    await user.click(await screen.findByRole("button", { name: "Save" }))
    expect(await screen.findByText("Promotion saved")).toBeInTheDocument()
    expect(api.callsTo("admin.promotions.setChannels")).toHaveLength(0)
  })

  it("hides write controls without promotions:write", async () => {
    openEdit(["promotions:read"], { "admin.promotions.get": () => promotion(3) })

    expect(await screen.findByLabelText("Name")).toBeDisabled()
    expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Delete" })).not.toBeInTheDocument()
  })
})

describe("promotionsForm priority", () => {
  it("rejects an empty priority and never sends NaN", async () => {
    const { buildCreate, emptyPromotion } = await import("./promotionsForm")
    const built = buildCreate({ ...emptyPromotion, name: "Sale", priority: "" })
    expect(built.errors.priority).toBe("Priority is required.")
    expect(Number.isNaN(built.input.priority)).toBe(false)
    expect(built.input.priority).toBe(0)
  })
})

describe("PromotionForm priority error", () => {
  it("shows the required error in the form without calling the API", async () => {
    const { api, user } = openCreate({
      "admin.promotions.create": () => ({ ok: true, publicId: "prm_new", version: 0 }),
    })
    await user.type(await screen.findByLabelText("Name"), "Empty priority")
    const priority = screen.getByLabelText("Priority")
    await user.clear(priority)
    await user.click(screen.getByRole("button", { name: "Create" }))

    expect(await screen.findByText("Priority is required.")).toBeInTheDocument()
    expect(priority).toHaveAttribute("aria-describedby", "priority-error")
    expect(api.callsTo("admin.promotions.create")).toHaveLength(0)
  })
})

it("sends a promotion of a sales tool to that tool", async () => {
  const offer = { publicId: "off_1", kind: "bundle", name: "Buy more" }
  mockApi({
    "admin.me": me(["promotions:read", "promotions:write"]),
    "admin.promotions.get": () => ({ ...promotion(), offer }),
  })
  renderApp("/promotions/prm_1")
  const link = await screen.findByRole("link", { name: "Open the sales tool" })
  expect(link).toHaveAttribute("href", expect.stringContaining("/offers/bundle/off_1"))
  expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument()
})
