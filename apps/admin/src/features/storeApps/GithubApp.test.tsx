import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const source = { repo: "acme/apps", ref: null, folder: "depot", commit: "abc" }
const app = {
  key: "depot",
  name: "Depot notes",
  icon: { glyph: "package", color: "orange" },
  description: "",
  enabled: true,
  currentVersion: 2,
  permissions: [],
  hasPage: false,
  health: { state: "ok", error: null, unused: false },
  source,
  drafts: [{ id: "sad_2", updatedAt: 0, source: { ...source, commit: "def" } }],
}
const base = {
  "admin.me": me(["apps:read", "apps:write"]),
  "admin.apps.list": () => ({ items: [] }),
  "admin.storeApps.list": () => ({ available: true, items: [app] }),
}

it("opens a draft from a repository", async () => {
  const { callsTo } = mockApi({
    ...base,
    "admin.storeApps.drafts.fromGithub": () => ({ id: "sad_1" }),
  })
  const { router } = renderApp("/settings/apps?embedded=1")
  await userEvent.click(await screen.findByRole("link", { name: "Add from GitHub" }))
  await userEvent.type(await screen.findByLabelText("Repository address"), "acme/apps ")
  await userEvent.click(screen.getByRole("button", { name: "Open as draft" }))
  await waitFor(() => expect(router.state.location.pathname).toContain("drafts/sad_1"))
  expect(callsTo("admin.storeApps.drafts.fromGithub")[0]?.input).toEqual({ address: "acme/apps" })
})

it("shows where an app comes from and that something new waits, and looks when asked", async () => {
  const { callsTo } = mockApi({
    ...base,
    "admin.storeApps.drafts.update": () => ({ id: null }),
  })
  renderApp("/settings/apps?embedded=1")
  expect(await screen.findByRole("link", { name: "From acme/apps/depot" })).toHaveAttribute(
    "href",
    "https://github.com/acme/apps/tree/abc/depot",
  )
  expect(screen.getByText("Update available")).toBeInTheDocument()
  expect(screen.getByRole("link", { name: /Review update/ })).toBeInTheDocument()
  await userEvent.click(screen.getByRole("button", { name: "Check for updates" }))
  expect(await screen.findByText("This app is up to date")).toBeInTheDocument()
  expect(callsTo("admin.storeApps.drafts.update")[0]?.input).toEqual({ key: "depot" })
})
