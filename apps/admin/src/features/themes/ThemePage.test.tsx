import { fireEvent, screen, waitFor } from "@testing-library/react"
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
  it("shows the current builds and draft settings for the active channel", async () => {
    mockApi(handlers(["themes:read"]))
    renderApp("/settings/theme?embedded=1")

    expect(await screen.findByRole("heading", { name: "Theme" })).toBeInTheDocument()
    expect(screen.getByText("Aurora (builtin), active channel")).toBeInTheDocument()
    expect(screen.getByText("Version 4")).toBeInTheDocument()
    expect(screen.getByText("1.2.0 · abcdef1")).toBeInTheDocument()
    expect(screen.getByText("1.1.0 · 1234567")).toBeInTheDocument()
    expect(screen.getByRole("textbox", { name: "Settings JSON" })).toHaveValue(
      JSON.stringify({ primaryColor: "#111111" }, null, 2),
    )
  })

  it("validates JSON before saving a draft", async () => {
    const api = mockApi(handlers(["themes:read", "themes:write"]))
    const user = userEvent.setup()
    renderApp("/settings/theme?embedded=1")

    const textarea = await screen.findByRole("textbox", { name: "Settings JSON" })
    fireEvent.change(textarea, { target: { value: "not json" } })
    await user.click(screen.getByRole("button", { name: "Save draft" }))

    expect(await screen.findByText("Settings must be valid JSON.")).toBeInTheDocument()
    expect(api.callsTo("admin.themes.saveDraftSettings")).toHaveLength(0)
  })

  it("saves the draft with the current version", async () => {
    const api = mockApi({
      ...handlers(["themes:read", "themes:write"]),
      "admin.themes.saveDraftSettings": () => ({ version: 5 }),
    })
    const user = userEvent.setup()
    renderApp("/settings/theme?embedded=1")

    const textarea = await screen.findByRole("textbox", { name: "Settings JSON" })
    fireEvent.change(textarea, { target: { value: '{"primaryColor":"#222222"}' } })
    await user.click(screen.getByRole("button", { name: "Save draft" }))

    await waitFor(() => expect(api.callsTo("admin.themes.saveDraftSettings")).toHaveLength(1))
    expect(api.callsTo("admin.themes.saveDraftSettings")[0]?.input).toEqual({
      themeId: "thm_1",
      settings: { primaryColor: "#222222" },
      expectedVersion: 4,
    })
  })

  it("publishes the draft only after confirmation", async () => {
    const api = mockApi({
      ...handlers(["themes:read", "themes:write"]),
      "admin.themes.publishSettings": () => ({ version: 5 }),
    })
    const user = userEvent.setup()
    renderApp("/settings/theme?embedded=1")

    await user.click(await screen.findByRole("button", { name: "Publish" }))
    await user.click(await screen.findByRole("button", { name: "Publish settings" }))

    await waitFor(() => expect(api.callsTo("admin.themes.publishSettings")).toHaveLength(1))
    expect(api.callsTo("admin.themes.publishSettings")[0]?.input).toEqual({
      themeId: "thm_1",
      expectedVersion: 4,
    })
    expect(api.callsTo("admin.themes.publishBuild")).toHaveLength(0)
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

  it("hides write actions without themes:write", async () => {
    mockApi(handlers(["themes:read"]))
    renderApp("/settings/theme?embedded=1")

    expect(await screen.findByRole("textbox", { name: "Settings JSON" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Save draft" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Publish" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Roll back" })).not.toBeInTheDocument()
  })

  it("shows the server message and reloads on a version conflict", async () => {
    const api = mockApi({
      ...handlers(["themes:read", "themes:write"]),
      "admin.themes.saveDraftSettings": () => {
        throw new ApiFail("CONFLICT", 409, "Theme settings changed; reload and try again.")
      },
    })
    const user = userEvent.setup()
    renderApp("/settings/theme?embedded=1")

    await user.click(await screen.findByRole("button", { name: "Save draft" }))

    expect(
      await screen.findByText("Theme settings changed; reload and try again."),
    ).toBeInTheDocument()
    await waitFor(() => expect(api.callsTo("admin.themes.state")).toHaveLength(2))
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
