import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const icon = { glyph: "package", color: "orange" }
const source = { app: "depot", version: "1.0.0", publisher: "acme", digest: "a" }
const own = {
  key: "depot",
  name: "Depot notes",
  icon,
  description: "",
  enabled: true,
  currentVersion: 2,
  permissions: [],
  hasPage: false,
  health: { state: "ok", error: null, unused: false },
  source,
  drafts: [{ id: "sad_2", updatedAt: 0, source: { ...source, version: "1.1.0" } }],
}
const listed = (key: string, name: string) => ({
  key,
  name,
  icon,
  publisher: "acme",
  source: "https://github.com/acme/apps",
  license: "MIT",
  version: "1.1.0",
  about: { en: `${name} for every shop.` },
  permissions: ["orders:read"],
  services: ["api.acme.test"],
  withdrawn: null,
  digest: "b",
})
const base = {
  "admin.me": me(["apps:read", "apps:write"]),
  "admin.apps.list": () => ({ items: [] }),
  "admin.storeApps.list": () => ({ available: true, items: [own] }),
  "admin.storeApps.catalog": () => ({
    items: [listed("depot", "Depot notes"), listed("labels", "Labels")],
  }),
}

it("adds an app from the store as a draft, and marks one the shop has", async () => {
  const { callsTo } = mockApi({
    ...base,
    "admin.storeApps.drafts.fromStore": () => ({ id: "sad_1" }),
  })
  const { router } = renderApp("/settings/apps?embedded=1")
  await userEvent.click(await screen.findByRole("link", { name: "App store" }))
  expect(await screen.findByText("Added")).toBeInTheDocument()
  expect(screen.getAllByText("Sends data to: api.acme.test")).toHaveLength(2)
  await userEvent.type(screen.getByRole("searchbox", { name: "Search apps" }), "lab")
  expect(screen.queryByText("Depot notes for every shop.")).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole("button", { name: "Add Labels" }))
  await waitFor(() => expect(router.state.location.pathname).toContain("drafts/sad_1"))
  expect(callsTo("admin.storeApps.drafts.fromStore")[0]?.input).toEqual({ app: "labels" })
})

it("shows that a new version waits, and looks when asked", async () => {
  const { callsTo } = mockApi({
    ...base,
    "admin.storeApps.drafts.update": () => ({ id: null, version: null }),
  })
  renderApp("/settings/apps?embedded=1")
  expect(await screen.findByRole("link", { name: "App store: acme, 1.0.0" })).toHaveAttribute(
    "href",
    "https://apps.openmers.com/depot",
  )
  expect(screen.getByText("Update waits for approval")).toBeInTheDocument()
  await userEvent.click(screen.getByRole("button", { name: "Check for updates" }))
  expect(await screen.findByText("This app is up to date")).toBeInTheDocument()
  expect(callsTo("admin.storeApps.drafts.update")[0]?.input).toEqual({ key: "depot" })
})
