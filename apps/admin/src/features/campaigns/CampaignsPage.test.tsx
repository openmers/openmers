import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const row = (publicId: string, name: string, status: "draft" | "queued") => ({
  publicId,
  name,
  subject: "Hello",
  body: "Body",
  status,
  recipientCount: status === "queued" ? 3 : 0,
  createdAt: 0,
  updatedAt: 100,
})

function open() {
  const api = mockApi({
    "admin.me": me(["customers:read", "customers:write"]),
    "admin.campaigns.list": () => ({
      items: [row("cmp_draft", "Draft", "draft"), row("cmp_queued", "Queued", "queued")],
    }),
    "admin.campaigns.duplicate": () => row("cmp_copy", "Queued (copy)", "draft"),
  })
  renderApp("/campaigns?embedded=1")
  return { api, user: userEvent.setup() }
}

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

  it("duplicates a row and hides Edit for non-drafts", async () => {
    const { api, user } = open()
    expect(await screen.findByRole("cell", { name: "queued" })).toBeInTheDocument()
    expect(screen.getAllByRole("button", { name: "Edit" })).toHaveLength(1)
    expect(screen.getByRole("cell", { name: "3" })).toBeInTheDocument()
    const buttons = screen.getAllByRole("button", { name: "Duplicate" })
    expect(buttons).toHaveLength(2)
    await user.click(buttons[1] as HTMLElement)
    await waitFor(() =>
      expect(api.callsTo("admin.campaigns.duplicate")[0]?.input).toEqual({
        publicId: "cmp_queued",
      }),
    )
  })

  it("caps campaign fields and explains missing values", async () => {
    mockApi({
      "admin.me": me(["customers:read", "customers:write"]),
      "admin.campaigns.list": () => ({ items: [] }),
    })
    const user = userEvent.setup()
    renderApp("/campaigns?embedded=1")

    await user.click(await screen.findByRole("button", { name: "New campaign" }))
    expect(screen.getByLabelText("Name")).toHaveAttribute("maxLength", "200")
    expect(screen.getByLabelText("Subject")).toHaveAttribute("maxLength", "200")
    expect(screen.getByLabelText("Body")).toHaveAttribute("maxLength", "100000")
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled()
    expect(screen.queryAllByRole("alert")).toHaveLength(0)
    expect(screen.getByLabelText("Name")).not.toHaveAttribute("aria-describedby")

    await user.click(screen.getByLabelText("Name"))
    await user.tab()
    expect(screen.getByRole("alert")).toHaveTextContent("Name is required.")
    expect(screen.getByLabelText("Name")).toHaveAttribute("aria-describedby", "campaign-name-error")
    expect(screen.getByLabelText("Name")).toHaveAttribute("aria-invalid", "true")
    expect(screen.queryAllByRole("alert")).toHaveLength(1)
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
        return { items: [row("cmp_draft", "Draft", "draft")] }
      },
    })
    renderApp("/campaigns?embedded=1")
    const user = userEvent.setup()
    expect(await screen.findByRole("cell", { name: "draft" })).toBeInTheDocument()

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
    expect(screen.getByRole("cell", { name: "draft" })).toBeInTheDocument()

    release?.()
    await waitFor(() => expect(input).toHaveFocus())
  })
})
