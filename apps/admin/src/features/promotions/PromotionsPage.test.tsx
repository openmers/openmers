import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"
import { PROMOTIONS_PAGE_SIZE } from "./PromotionsPage"

afterEach(() => vi.unstubAllGlobals())

const promotion = (n: number) => ({
  publicId: `prm_${n}`,
  name: `Promotion ${n}`,
  version: 1,
  startsAt: null,
  endsAt: null,
  enabled: n !== 99,
  priority: 0,
  couponCode: `CODE${n}`,
  usageLimit: n === 2 ? 10 : null,
  perCustomerLimit: null,
  used: n === 2 ? 3 : 0,
  stackable: false,
  combinesWith: null,
  applyToContract: false,
  tags: [],
  actionCodes: ["linePercent"],
  conditionCodes: ["customerGroup"],
  discountClasses: ["product"],
  createdAt: 0,
  updatedAt: 1_700_000_000_000,
})

const detail = (publicId: string) => ({
  ...promotion(Number(publicId.split("_")[1] ?? 1)),
  publicId,
  conditions: [],
  actions: [],
  channelIds: ["chn_main"],
})

function list(input: unknown) {
  const { cursor } = input as { cursor?: string }
  if (cursor === "c2") return { items: [promotion(99)], nextCursor: null }
  const items = Array.from({ length: PROMOTIONS_PAGE_SIZE }, (_, index) => promotion(index + 1))
  return { items, nextCursor: "c2" }
}

function handlers(permissions: string[], listHandler = list) {
  return {
    "admin.me": me(permissions),
    "admin.promotions.list": listHandler,
    "admin.promotions.get": (input: unknown) => detail((input as { publicId: string }).publicId),
  }
}

describe("PromotionsPage", () => {
  it("names a discount on the order as one and shows that a limited one ran out", async () => {
    mockApi(
      handlers(["promotions:read"], () => ({
        items: [{ ...promotion(1), usageLimit: 1, used: 1, discountClasses: ["order"] }],
        nextCursor: null,
      })),
    )
    renderApp("/promotions?embedded=1")
    expect(await screen.findByText("Percent off the order")).toBeInTheDocument()
    expect(screen.getByText("Used up")).toBeInTheDocument()
  })

  it("renders rows, the channel assignment and pages with the returned cursor", async () => {
    const api = mockApi(handlers(["promotions:read"]))
    const user = userEvent.setup()
    renderApp("/promotions?embedded=1")

    expect(await screen.findByRole("cell", { name: "Promotion 1" })).toBeInTheDocument()
    expect(api.callsTo("admin.promotions.list")[0]?.input).toEqual({
      limit: PROMOTIONS_PAGE_SIZE,
    })
    expect(await screen.findAllByText("chn_main")).not.toHaveLength(0)

    await user.click(screen.getByRole("button", { name: "Next" }))
    expect(await screen.findByRole("cell", { name: "Promotion 99" })).toBeInTheDocument()
    expect(api.callsTo("admin.promotions.list")[1]?.input).toEqual({
      cursor: "c2",
      limit: PROMOTIONS_PAGE_SIZE,
    })
  })

  it("shows usage against the limit, or infinity without one", async () => {
    mockApi(handlers(["promotions:read"]))
    renderApp("/promotions?embedded=1")

    expect(await screen.findByRole("cell", { name: "3 / 10" })).toBeInTheDocument()
    expect(screen.getAllByRole("cell", { name: "0 / ∞" }).length).toBeGreaterThan(0)
  })

  it("filters by enabled from the first page", async () => {
    const api = mockApi(handlers(["promotions:read"]))
    const user = userEvent.setup()
    renderApp("/promotions?embedded=1")
    await screen.findByRole("cell", { name: "Promotion 1" })

    await user.click(screen.getByRole("combobox", { name: "Enabled filter" }))
    await user.click(await screen.findByRole("option", { name: "Enabled" }))

    await waitFor(() =>
      expect(api.callsTo("admin.promotions.list").at(-1)?.input).toEqual({
        limit: PROMOTIONS_PAGE_SIZE,
        enabled: true,
      }),
    )
  })

  it("sends the typed search term from the first page", async () => {
    const api = mockApi(handlers(["promotions:read"]))
    const user = userEvent.setup()
    renderApp("/promotions?embedded=1")
    await screen.findByRole("cell", { name: "Promotion 1" })

    await user.click(screen.getByPlaceholderText("Search name, code or tag"))
    // Paste in one event: typing key by key races the search debounce on a loaded machine.
    await user.paste("summer")

    await waitFor(() =>
      expect(api.callsTo("admin.promotions.list").at(-1)?.input).toEqual({
        limit: PROMOTIONS_PAGE_SIZE,
        q: "summer",
      }),
    )
  })

  it("turns the chosen ones off with the version of each", async () => {
    const api = mockApi({
      ...handlers(["promotions:read", "promotions:write"]),
      "admin.promotions.update": () => ({ ok: true, publicId: "prm_1", version: 2 }),
    })
    const user = userEvent.setup()
    renderApp("/promotions?embedded=1")
    await screen.findByRole("cell", { name: "Promotion 1" })
    const boxes = screen.getAllByRole("checkbox")
    await user.click(boxes[1] as HTMLElement)
    await user.click(boxes[2] as HTMLElement)
    await user.click(await screen.findByRole("button", { name: /Turn off/ }))
    await waitFor(() => expect(api.callsTo("admin.promotions.update")).toHaveLength(2))
    expect(api.callsTo("admin.promotions.update").map(({ input }) => input)).toEqual([
      { publicId: "prm_1", version: 1, patch: { enabled: false } },
      { publicId: "prm_2", version: 1, patch: { enabled: false } },
    ])
  })

  it("hides the create action without promotions:write", async () => {
    mockApi(handlers(["promotions:read"]))
    renderApp("/promotions?embedded=1")

    expect(await screen.findByRole("cell", { name: "Promotion 1" })).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "New promotion" })).not.toBeInTheDocument()
  })
})
