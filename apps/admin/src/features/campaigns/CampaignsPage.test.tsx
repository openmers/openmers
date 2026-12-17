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
})
