import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const row = (publicId: string, name: string, status: "draft" | "scheduled" | "queued") => ({
  publicId,
  name,
  subject: "Hello",
  body: "Body",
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

function open() {
  const api = mockApi({
    "admin.me": me(["customers:read", "customers:write"]),
    "admin.campaigns.list": () => ({
      items: [row("cmp_draft", "News", "draft"), row("cmp_queued", "Queued", "queued")],
    }),
    "admin.campaigns.stop": () => row("cmp_queued", "Queued", "queued"),
    "admin.campaigns.delete": () => ({ ok: true }),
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
    expect(await screen.findByRole("cell", { name: "2 sent · 1 waiting" })).toBeInTheDocument()
    expect(screen.getAllByRole("button", { name: "Edit" })).toHaveLength(1)
    expect(screen.getAllByRole("button", { name: "Stop" })).toHaveLength(1)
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

  it("asks before it stops a campaign or deletes a draft", async () => {
    const { api, user } = open()
    for (const [name, path] of [
      ["Stop", "admin.campaigns.stop"],
      ["Delete", "admin.campaigns.delete"],
    ] as const) {
      await user.click(await screen.findByRole("button", { name }))
      const dialog = within(await screen.findByRole("alertdialog"))
      expect(api.callsTo(path)).toHaveLength(0)
      await user.click(dialog.getByRole("button", { name }))
      await waitFor(() => expect(api.callsTo(path)).toHaveLength(1))
    }
  })

  it("tries a campaign on oneself, then sends it to the shown customers", async () => {
    const api = mockApi({
      "admin.me": me(["customers:read", "customers:write"]),
      "admin.campaigns.list": () => ({ items: [row("cmp_draft", "News", "draft")] }),
      "admin.campaigns.testSend": () => ({ status: "sent" }),
      "admin.campaigns.preview": () => ({ count: 2, sample: ["a@x.test"] }),
      "admin.campaigns.queue": () => ({ campaign: row("cmp_draft", "News", "queued"), queued: 2 }),
    })
    const user = userEvent.setup()
    renderApp("/campaigns?embedded=1")
    await user.click(await screen.findByRole("button", { name: "Send me a test" }))
    expect(await screen.findByText("Test sent to your own address")).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Send" }))
    expect(await screen.findByText("2 recipient(s) will receive this email.")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Send" }))
    await waitFor(() => expect(api.callsTo("admin.campaigns.queue")).toHaveLength(1))
  })

  it("caps campaign fields and explains missing values", async () => {
    mockApi({
      "admin.me": me(["customers:read", "customers:write"]),
      "admin.campaigns.list": () => ({ items: [] }),
    })
    const user = userEvent.setup()
    renderApp("/campaigns?embedded=1")

    await user.click(await screen.findByRole("button", { name: "New campaign" }))
    await user.click(await screen.findByRole("button", { name: /^Blank/ }))
    expect(screen.getByLabelText("Name")).toHaveAttribute("maxLength", "200")
    expect(screen.getByLabelText("Subject")).toHaveAttribute("maxLength", "200")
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
