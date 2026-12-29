import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const row = (publicId: string, name: string, status: "draft" | "scheduled" | "queued") => ({
  publicId,
  name,
  subject: "Hello",
  channel: "email",
  previewText: "",
  blocks: [],
  status,
  group: null,
  scheduledAt: status === "scheduled" ? 1_900_000_000_000 : null,
  recipientCount: status === "queued" ? 3 : 0,
  pendingCount: status === "queued" ? 1 : 0,
  sentCount: status === "queued" ? 2 : 0,
  skippedCount: 0,
  failedCount: 0,
  createdAt: 0,
  updatedAt: 100,
})

describe("CampaignsPage", () => {
  it("renders the empty state inside a padded container", async () => {
    mockApi({
      "admin.me": me(["customers:read"]),
      "admin.campaigns.list": () => ({ items: [] }),
    })
    renderApp("/campaigns?embedded=1")

    const empty = await screen.findByText("No campaigns yet.")
    expect(empty.parentElement).not.toBeNull()
    expect(empty.parentElement).not.toHaveClass("px-0")
  })

  it("lists campaigns with what became of them, each on a page of its own", async () => {
    mockApi({
      "admin.me": me(["customers:read", "customers:write"]),
      "admin.campaigns.list": () => ({
        items: [row("cmp_draft", "News", "draft"), row("cmp_queued", "Queued", "queued")],
      }),
    })
    renderApp("/campaigns?embedded=1")
    expect(await screen.findByRole("cell", { name: "2 sent · 1 waiting" })).toBeInTheDocument()
    expect(screen.getByRole("cell", { name: "3" })).toBeInTheDocument()
    const link = screen.getByRole("link", { name: "News" })
    expect(link).toHaveAttribute("href", expect.stringContaining("/campaigns/cmp_draft"))
  })

  it("keeps the search input mounted and focused while results reload", async () => {
    let release: (() => void) | undefined
    const pending = new Promise<void>((resolve) => {
      release = resolve
    })
    const api = mockApi({
      "admin.me": me(["customers:read", "customers:write"]),
      "admin.campaigns.list": async (input: unknown) => {
        if ((input as { q?: string } | undefined)?.q) await pending
        return { items: [row("cmp_draft", "News", "draft")] }
      },
    })
    renderApp("/campaigns?embedded=1")
    const user = userEvent.setup()
    expect(await screen.findByRole("cell", { name: "Draft" })).toBeInTheDocument()

    const input = screen.getByRole("searchbox", { name: "Search campaigns" })
    await user.click(input)
    await user.type(input, "spring")
    await waitFor(() =>
      expect(
        api
          .callsTo("admin.campaigns.list")
          .some((call) => (call.input as { q?: string })?.q === "spring"),
      ).toBe(true),
    )

    expect(input).toHaveValue("spring")
    expect(input).toHaveFocus()
    expect(screen.getByRole("cell", { name: "Draft" })).toBeInTheDocument()

    release?.()
    await waitFor(() => expect(input).toHaveFocus())
  })
})
