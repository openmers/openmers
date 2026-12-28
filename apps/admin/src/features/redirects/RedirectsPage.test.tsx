import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"
import { REDIRECTS_PAGE_SIZE } from "./RedirectsPage"

afterEach(() => vi.unstubAllGlobals())

const redirect = (n: number) => ({
  fromPath: `/old-${n}`,
  toPath: `/new-${n}`,
  status: 301 as const,
  source: "manual" as const,
  hits: 0,
  createdAt: 0,
  updatedAt: 1_700_000_000_000,
})

describe("RedirectsPage", () => {
  it("lists redirects and pages with the returned cursor", async () => {
    const api = mockApi({
      "admin.me": me(["settings:read"]),
      "admin.redirects.list": (input: unknown) => {
        const { cursor } = input as { cursor?: string }
        if (cursor === "next") return { items: [redirect(99)], nextCursor: null }
        const items = Array.from({ length: REDIRECTS_PAGE_SIZE }, (_, index) => redirect(index + 1))
        return { items, nextCursor: "next" }
      },
    })
    const user = userEvent.setup()
    renderApp("/settings/redirects?embedded=1")

    expect(await screen.findByRole("cell", { name: "/old-1" })).toBeInTheDocument()
    expect(screen.getByRole("cell", { name: "/new-1" })).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Next" }))
    expect(await screen.findByRole("cell", { name: "/old-99" })).toBeInTheDocument()
    expect(api.callsTo("admin.redirects.list")[1]?.input).toEqual({
      cursor: "next",
      limit: REDIRECTS_PAGE_SIZE,
    })
  })

  it("searches once, debounced, from the first page", async () => {
    const api = mockApi({
      "admin.me": me(["settings:read"]),
      "admin.redirects.list": () => ({ items: [redirect(1)], nextCursor: "next" }),
    })
    const user = userEvent.setup()
    renderApp("/settings/redirects?embedded=1")

    await screen.findByRole("cell", { name: "/old-1" })
    await user.click(screen.getByRole("button", { name: "Next" }))
    await waitFor(() =>
      expect(api.callsTo("admin.redirects.list").at(-1)?.input).toMatchObject({ cursor: "next" }),
    )
    await user.click(screen.getByPlaceholderText("Search paths"))
    // Paste in one event: typing key by key races the search debounce on a loaded machine.
    await user.paste("old")
    await waitFor(() =>
      expect(api.callsTo("admin.redirects.list").at(-1)?.input).toEqual({
        limit: REDIRECTS_PAGE_SIZE,
        q: "old",
      }),
    )
    const qs = api.callsTo("admin.redirects.list").map((c) => (c.input as { q?: string }).q)
    expect(qs.filter((q) => q !== undefined)).toEqual(["old"])
  })

  it("edits a redirect's target and status", async () => {
    const api = mockApi({
      "admin.me": me(["settings:read", "settings:write"]),
      "admin.redirects.list": () => ({ items: [redirect(1)], nextCursor: null }),
      "admin.redirects.update": () => ({
        ok: true,
        fromPath: "/old-1",
        toPath: "/new-target",
        status: 302,
      }),
    })
    const user = userEvent.setup()
    renderApp("/settings/redirects?embedded=1")

    await user.click(await screen.findByRole("link", { name: "Edit" }))
    const target = screen.getByLabelText("Target")
    expect(target).toHaveAttribute("maxLength", "500")
    expect(target).not.toHaveAttribute("aria-invalid")
    await user.clear(target)
    await user.click(screen.getByRole("button", { name: "Save" }))
    expect(target).toHaveAttribute("aria-invalid", "true")
    expect(target).toHaveAttribute("aria-describedby", "redirect-edit-error")
    expect(document.getElementById("redirect-edit-error")).toHaveAttribute("role", "alert")
    await user.type(target, "/new-target")
    await user.click(screen.getByRole("button", { name: "Save" }))

    await waitFor(() =>
      expect(api.callsTo("admin.redirects.update")[0]?.input).toEqual({
        fromPath: "/old-1",
        toPath: "/new-target",
        status: 301,
      }),
    )
  })

  it("hides the write actions without settings:write", async () => {
    mockApi({
      "admin.me": me(["settings:read"]),
      "admin.redirects.list": () => ({ items: [redirect(1)], nextCursor: null }),
    })
    renderApp("/settings/redirects?embedded=1")

    expect(await screen.findByRole("cell", { name: "/old-1" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Add" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Import" })).not.toBeInTheDocument()
  })

  it("keeps Import disabled until there is a row to import", async () => {
    mockApi({
      "admin.me": me(["settings:read", "settings:write"]),
      "admin.redirects.list": () => ({ items: [redirect(1)], nextCursor: null }),
    })
    const user = userEvent.setup()
    renderApp("/settings/redirects?embedded=1")

    const button = await screen.findByRole("button", { name: "Import" })
    expect(button).toBeDisabled()
    const textarea = screen.getByLabelText("One pair per line: old path, space, new path")
    await user.type(textarea, "# comment")
    expect(button).toBeDisabled()
    await user.type(textarea, "\n/old /new")
    expect(button).toBeEnabled()
  })

  it("adds a redirect and imports pasted rows", async () => {
    const api = mockApi({
      "admin.me": me(["settings:read", "settings:write"]),
      "admin.redirects.list": () => ({ items: [redirect(1)], nextCursor: null }),
      "admin.redirects.create": () => ({
        ok: true,
        fromPath: "/from",
        toPath: "/to",
        status: 301,
      }),
      "admin.redirects.import": () => ({ items: [], created: 0, skipped: 0 }),
    })
    const user = userEvent.setup()
    renderApp("/settings/redirects?embedded=1")

    expect(await screen.findByLabelText("Old path")).toHaveAttribute("maxLength", "500")
    expect(screen.getByLabelText("New path")).toHaveAttribute("maxLength", "500")
    await user.type(screen.getByLabelText("Old path"), "/from")
    await user.type(screen.getByLabelText("New path"), "/to")
    await user.click(screen.getByRole("button", { name: "Add" }))
    await waitFor(() =>
      expect(api.callsTo("admin.redirects.create")[0]?.input).toEqual({
        fromPath: "/from",
        toPath: "/to",
        status: 301,
      }),
    )

    await user.type(
      screen.getByLabelText("One pair per line: old path, space, new path"),
      "/one /target-one\n/two /target-two",
    )
    await user.click(screen.getByRole("button", { name: "Import" }))
    await waitFor(() =>
      expect(api.callsTo("admin.redirects.import")[0]?.input).toEqual({
        items: [
          { fromPath: "/one", toPath: "/target-one" },
          { fromPath: "/two", toPath: "/target-two" },
        ],
      }),
    )
  })

  it("warns that a redirect hides the page at the old path", async () => {
    mockApi({
      "admin.me": me(["settings:read", "settings:write"]),
      "admin.redirects.list": () => ({ items: [], nextCursor: null }),
      "admin.redirects.check": (input: unknown) => ({
        shows: (input as { path: string }).path === "/mug" ? "product" : null,
      }),
    })
    const user = userEvent.setup()
    renderApp("/settings/redirects?embedded=1")
    const from = await screen.findByLabelText("Old path")
    await user.click(from)
    await user.paste("/mug")
    expect(await screen.findByText(/A page of your shop is live/)).toBeInTheDocument()
    await user.type(from, "s")
    expect(screen.queryByText(/A page of your shop is live/)).not.toBeInTheDocument()
  })
})
