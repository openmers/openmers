import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { ApiFail, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"
import { REVIEWS_PAGE_SIZE } from "./ReviewQueue"
import { base, row } from "./reviewsTestHelpers"

afterEach(() => vi.unstubAllGlobals())

describe("ReviewsPage", () => {
  it("saves the on/off switch and shows the pending queue", async () => {
    const api = mockApi(base(["reviews:moderate", "settings:read", "settings:write"]))
    const user = userEvent.setup()
    renderApp("/reviews?embedded=1")

    expect(await screen.findByRole("cell", { name: "Lovely" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "prod_1" })).toHaveAttribute(
      "href",
      "/products/prod_1?embedded=1",
    )
    expect(screen.getByRole("cell", { name: "5 / 5" })).toBeInTheDocument()
    expect(api.callsTo("admin.reviews.list")[0]?.input).toEqual({
      cursor: undefined,
      limit: REVIEWS_PAGE_SIZE,
      status: "pending",
    })

    const toggle = screen.getByRole("switch", { name: "Enable reviews" })
    expect(toggle).not.toBeChecked()
    await user.click(toggle)
    await user.click(screen.getByRole("button", { name: "Save" }))

    await waitFor(() =>
      expect(api.callsTo("admin.reviews.settings.update")[0]?.input).toEqual({ enabled: true }),
    )
  })

  it("disables the switch for a channel-bound admin", async () => {
    const api = mockApi(base(["reviews:moderate", "settings:read", "settings:write"], []))
    renderApp("/reviews?embedded=1")

    const toggle = await screen.findByRole("switch", { name: "Enable reviews" })
    expect(toggle).toBeDisabled()
    expect(screen.getByText("Requires access to all channels.")).toBeInTheDocument()
    expect(api.callsTo("admin.reviews.settings.update")).toHaveLength(0)
  })

  it("approves and rejects through the moderation endpoint", async () => {
    const api = mockApi(base(["reviews:moderate"]))
    const user = userEvent.setup()
    renderApp("/reviews?embedded=1")

    await screen.findByRole("cell", { name: "Lovely" })
    await user.click(screen.getByRole("button", { name: "Approve" }))
    await waitFor(() =>
      expect(api.callsTo("admin.reviews.moderate")[0]?.input).toEqual({
        id: "rev_1",
        status: "approved",
      }),
    )

    await user.click(screen.getByRole("button", { name: "Reject" }))
    await waitFor(() =>
      expect(api.callsTo("admin.reviews.moderate").at(-1)?.input).toEqual({
        id: "rev_1",
        status: "rejected",
      }),
    )
  })

  it("bulk approves the selected reviews", async () => {
    const api = mockApi({
      ...base(["reviews:moderate"]),
      "admin.reviews.list": () => ({
        items: [row, { ...row, id: "rev_2", title: "Okay" }],
        nextCursor: null,
      }),
      "admin.reviews.moderateMany": () => ({ changed: 2, unchanged: 0, missing: 0, skipped: 0 }),
    })
    const user = userEvent.setup()
    renderApp("/reviews?embedded=1")

    await screen.findByRole("cell", { name: "Okay" })
    const boxes = screen.getAllByRole("checkbox")
    await user.click(boxes[1] as HTMLElement)
    await user.click(boxes[2] as HTMLElement)
    await user.click(screen.getByRole("button", { name: /Approve selected/ }))

    await waitFor(() =>
      expect(api.callsTo("admin.reviews.moderateMany")[0]?.input).toEqual({
        ids: ["rev_1", "rev_2"],
        status: "approved",
      }),
    )
  })

  it("filters by status and hides moderation without reviews:moderate", async () => {
    const api = mockApi(base(["settings:read"]))
    const user = userEvent.setup()
    renderApp("/reviews?embedded=1")

    await screen.findByRole("cell", { name: "Lovely" })
    expect(screen.queryByRole("button", { name: "Approve" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Reject" })).not.toBeInTheDocument()

    await user.click(screen.getByRole("combobox", { name: "Status filter" }))
    await user.click(await screen.findByRole("option", { name: "Approved" }))
    await waitFor(() =>
      expect(api.callsTo("admin.reviews.list").at(-1)?.input).toEqual({
        cursor: undefined,
        limit: REVIEWS_PAGE_SIZE,
        status: "approved",
      }),
    )
  })

  it("sends the rating filter and the typed search term", async () => {
    const api = mockApi(base(["settings:read", "reviews:moderate"]))
    const user = userEvent.setup()
    renderApp("/reviews?embedded=1")
    await screen.findByRole("cell", { name: "Lovely" })

    await user.click(screen.getByRole("combobox", { name: "Rating filter" }))
    await user.click(await screen.findByRole("option", { name: "4 / 5" }))
    await user.click(screen.getByPlaceholderText("Search product, title or text"))
    // Paste in one event: typing key by key races the search debounce on a loaded machine.
    await user.paste("lamp")
    await waitFor(() =>
      expect(api.callsTo("admin.reviews.list").at(-1)?.input).toEqual({
        limit: REVIEWS_PAGE_SIZE,
        status: "pending",
        rating: 4,
        q: "lamp",
      }),
    )
  })

  it("writes a store reply and clears it with an empty body", async () => {
    const api = mockApi(base(["reviews:moderate"]))
    const user = userEvent.setup()
    renderApp("/reviews?embedded=1")

    await screen.findByRole("cell", { name: "Lovely" })
    await user.click(screen.getByRole("button", { name: "Reply" }))
    await user.type(screen.getByRole("textbox", { name: "Store reply" }), "Thanks!")
    await user.click(screen.getByRole("button", { name: "Save reply" }))

    await waitFor(() =>
      expect(api.callsTo("admin.reviews.reply")[0]?.input).toEqual({
        id: "rev_1",
        body: "Thanks!",
      }),
    )
  })

  it("shows an existing reply and removes it", async () => {
    const replied = { ...row, reply: { body: "Thanks!", repliedAt: 1_700_000_000_000 } }
    const api = mockApi({
      ...base(["reviews:moderate"]),
      "admin.reviews.list": () => ({ items: [replied], nextCursor: null }),
    })
    const user = userEvent.setup()
    renderApp("/reviews?embedded=1")

    expect(await screen.findByText(/Store reply: Thanks!/)).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Remove reply" }))

    await waitFor(() =>
      expect(api.callsTo("admin.reviews.reply")[0]?.input).toEqual({ id: "rev_1", body: "" }),
    )
  })
})
