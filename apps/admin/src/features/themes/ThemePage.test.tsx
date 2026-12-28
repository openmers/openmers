import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { ApiFail, me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const readyBuild = {
  id: "bld_2",
  commitSha: "abcdef1234567890",
  state: "ready" as const,
  shellVersion: "1.2.0",
  createdAt: 0,
}
const previousBuild = {
  ...readyBuild,
  id: "bld_1",
  commitSha: "1234567abcdef",
  shellVersion: "1.1.0",
}

function themeState(draft: Record<string, unknown> | null = { primaryColor: "#111111" }) {
  return {
    theme: { id: "thm_1", name: "Aurora", source: "builtin", status: "active" },
    publishedBuild: readyBuild,
    previousBuild,
    settings: { draft, published: { primaryColor: "#000000" }, version: 4 },
  }
}

function handlers(permissions: string[], state = themeState()) {
  return {
    "admin.me": me(permissions),
    "admin.themes.state": () => state,
  }
}

describe("ThemePage", () => {
  it("lists the parts of the look, the preview and the builds", async () => {
    mockApi(
      handlers(["themes:read"], themeState({ primaryColor: "#111111", radius: 4, font: "serif" })),
    )
    renderApp("/settings/theme?embedded=1")
    expect(await screen.findByRole("link", { name: "Colors" })).toBeInTheDocument()
    expect(screen.getByText("1 of 36 colors of your own")).toBeInTheDocument()
    expect(screen.getByText("Font of the text: Serif")).toBeInTheDocument()
    expect(screen.getByText("Roundness of the corners: 4px")).toBeInTheDocument()
    expect(screen.getByText("1.2.0 · abcdef1")).toBeInTheDocument()
    const frame = screen.getByTitle<HTMLIFrameElement>("Store preview")
    expect(JSON.parse(new URL(frame.src).searchParams.get("om_theme") ?? "")).toMatchObject({
      radius: 4,
    })
    expect(screen.getByText(/saved as a draft/)).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Publish" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Roll back" })).not.toBeInTheDocument()
  })

  it("saves only what was changed on a part's page", async () => {
    const api = mockApi({
      ...handlers(["themes:read", "themes:write"]),
      "admin.themes.changeSettings": () => ({ themeId: "thm_1", version: 5, settings: {} }),
    })
    const user = userEvent.setup()
    renderApp("/settings/theme/colors?embedded=1")
    const primary = await screen.findByLabelText("Primary color")
    expect(screen.queryByText("Colors of a dark page")).not.toBeInTheDocument()
    const save = screen.getByRole("button", { name: "Save draft" })
    expect(save).toBeDisabled()
    await user.clear(primary)
    await user.type(primary, "#12")
    expect(screen.getByText(/Use a hex color/)).toBeInTheDocument()
    expect(save).toBeDisabled()
    await user.type(primary, "3456")
    await user.click(save)
    await waitFor(() => expect(api.callsTo("admin.themes.changeSettings")).toHaveLength(1))
    expect(api.callsTo("admin.themes.changeSettings")[0]?.input).toEqual({
      changes: { primaryColor: "#123456" },
    })
  })

  it("shows the dark colors where a page can be dark, and refuses a number out of range", async () => {
    mockApi(handlers(["themes:read", "themes:write"], themeState({ appearance: "auto" })))
    const user = userEvent.setup()
    const { unmount } = renderApp("/settings/theme/colors?embedded=1")
    expect(await screen.findByText("Colors of a dark page")).toBeInTheDocument()
    unmount()
    renderApp("/settings/theme/shape?embedded=1")
    const radius = await screen.findByLabelText("Roundness of the corners")
    await user.type(radius, "99")
    expect(radius).toHaveAttribute("aria-invalid", "true")
    expect(screen.getByRole("button", { name: "Save draft" })).toBeDisabled()
  })

  it("publishes or drops the draft", async () => {
    const api = mockApi({
      ...handlers(["themes:read", "themes:write"]),
      "admin.themes.publishSettings": () => ({ version: 5 }),
      "admin.themes.saveDraftSettings": () => ({ version: 5 }),
    })
    const user = userEvent.setup()
    renderApp("/settings/theme?embedded=1")
    await user.click(await screen.findByRole("button", { name: "Publish" }))
    await waitFor(() => expect(api.callsTo("admin.themes.publishSettings")).toHaveLength(1))
    expect(api.callsTo("admin.themes.publishSettings")[0]?.input).toEqual({
      themeId: "thm_1",
      expectedVersion: 4,
    })
    await user.click(screen.getByRole("button", { name: "Discard" }))
    await waitFor(() => expect(api.callsTo("admin.themes.saveDraftSettings")).toHaveLength(1))
    expect(api.callsTo("admin.themes.saveDraftSettings")[0]?.input).toEqual({
      themeId: "thm_1",
      settings: { primaryColor: "#000000" },
      expectedVersion: 4,
    })
  })

  it("rolls back the build only after confirmation", async () => {
    const api = mockApi({
      ...handlers(["themes:read", "themes:write"]),
      "admin.themes.rollback": () => ({ ok: true }),
    })
    const user = userEvent.setup()
    renderApp("/settings/theme?embedded=1")

    await user.click(await screen.findByRole("button", { name: "Roll back" }))
    await user.click(await screen.findByRole("button", { name: "Roll back theme" }))

    await waitFor(() => expect(api.callsTo("admin.themes.rollback")).toHaveLength(1))
    expect(api.callsTo("admin.themes.publishBuild")).toHaveLength(0)
  })

  it("shows the state error message", async () => {
    mockApi({
      "admin.me": me(["themes:read"]),
      "admin.themes.state": () => {
        throw new ApiFail("INTERNAL", 500, "Could not load theme settings.")
      },
    })
    renderApp("/settings/theme?embedded=1")

    expect(await screen.findByText("Could not load theme settings.")).toBeInTheDocument()
  })
})
