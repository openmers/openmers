import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { ApiFail, me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const apps = () => [
  {
    id: "app_1",
    appKey: "loyalty",
    kind: "private",
    name: "Loyalty",
    manifestUrl: null,
    appVersion: "1.2.0",
    permissions: ["orders:read", "customers:read"],
    channelIds: null,
    tokenPrefix: "oma_live_ab",
    status: "active",
    trusted: true,
    agentToolsEnabled: false,
    disabledAgentTools: [],
    version: 3,
    createdAt: 0,
    webhookUrls: ["https://a.example/hook", "https://b.example/hook"],
    webhooksSuspended: false,
  },
  {
    id: "app_2",
    appKey: "ship",
    kind: "manifest",
    name: "Ship",
    manifestUrl: "https://apps.example.com/ship.json",
    appVersion: null,
    permissions: [],
    channelIds: [1],
    tokenPrefix: "oma_live_cd",
    status: "active",
    trusted: false,
    agentToolsEnabled: true,
    disabledAgentTools: [],
    version: 1,
    createdAt: 0,
    webhookUrls: [],
    webhooksSuspended: true,
  },
]

function handlers(permissions: string[]) {
  return {
    "admin.me": me(permissions),
    "admin.apps.list": () => ({ items: apps() }),
  }
}

describe("AppsPage", () => {
  it("lists apps with kind, permissions, version and webhook suspension", async () => {
    mockApi(handlers(["apps:read"]))
    renderApp("/settings/apps?embedded=1")

    expect(await screen.findByRole("cell", { name: "Loyalty" })).toBeInTheDocument()
    expect(screen.getByText("Private")).toBeInTheDocument()
    expect(screen.getByText("Manifest")).toBeInTheDocument()
    expect(screen.getByText("orders:read, customers:read")).toBeInTheDocument()
    expect(screen.getByText("1.2.0")).toBeInTheDocument()
    expect(screen.getByText("Suspended")).toBeInTheDocument()
  })

  it("hides actions without apps:write", async () => {
    mockApi(handlers(["apps:read"]))
    renderApp("/settings/apps?embedded=1")

    expect(await screen.findByRole("cell", { name: "Loyalty" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Uninstall" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Resume webhooks" })).not.toBeInTheDocument()
  })

  it("uninstalls an app after confirmation", async () => {
    const api = mockApi({
      ...handlers(["apps:read", "apps:write"]),
      "admin.apps.uninstall": () => ({ ok: true }),
    })
    const user = userEvent.setup()
    renderApp("/settings/apps?embedded=1")

    const [uninstall] = await screen.findAllByRole("button", { name: "Uninstall" })
    await user.click(uninstall as HTMLElement)
    await user.click(await screen.findByRole("button", { name: "Uninstall app" }))

    await waitFor(() => expect(api.callsTo("admin.apps.uninstall")).toHaveLength(1))
    expect(api.callsTo("admin.apps.uninstall")[0]?.input).toEqual({ id: "app_1" })
  })

  it("shows the server error message when uninstall fails", async () => {
    mockApi({
      ...handlers(["apps:read", "apps:write"]),
      "admin.apps.uninstall": () => {
        throw new ApiFail("FORBIDDEN", 403, "Only a global admin can uninstall apps.")
      },
    })
    const user = userEvent.setup()
    renderApp("/settings/apps?embedded=1")

    const [uninstall] = await screen.findAllByRole("button", { name: "Uninstall" })
    await user.click(uninstall as HTMLElement)
    await user.click(await screen.findByRole("button", { name: "Uninstall app" }))

    expect(await screen.findByText("Only a global admin can uninstall apps.")).toBeInTheDocument()
  })

  it("resumes suspended webhooks for the app", async () => {
    const api = mockApi({
      ...handlers(["apps:read", "apps:write"]),
      "admin.apps.resumeWebhooks": () => ({ ok: true }),
    })
    const user = userEvent.setup()
    renderApp("/settings/apps?embedded=1")

    await user.click(await screen.findByRole("button", { name: "Resume webhooks" }))

    await waitFor(() => expect(api.callsTo("admin.apps.resumeWebhooks")).toHaveLength(1))
    expect(api.callsTo("admin.apps.resumeWebhooks")[0]?.input).toEqual({ id: "app_2" })
  })

  it("creates a new webhook secret and shows it until the window closes", async () => {
    const api = mockApi({
      ...handlers(["apps:read", "apps:write"]),
      "admin.apps.rotateWebhookSecret": () => ({ secret: "whsec_new", previousValidUntil: 1 }),
    })
    const user = userEvent.setup()
    renderApp("/settings/apps?embedded=1")

    // only the app with webhook addresses has the button
    await user.click(await screen.findByRole("button", { name: "New webhook secret" }))
    expect(api.callsTo("admin.apps.rotateWebhookSecret")).toHaveLength(0)
    await user.click(screen.getByRole("button", { name: "Create new secret" }))

    expect(await screen.findByLabelText("Webhook secret")).toHaveValue("whsec_new")
    expect(api.callsTo("admin.apps.rotateWebhookSecret")[0]?.input).toEqual({ id: "app_1" })
    await user.click(screen.getByRole("button", { name: "Done" }))
    await waitFor(() => expect(screen.queryByLabelText("Webhook secret")).not.toBeInTheDocument())
  })

  it("shows the list error message", async () => {
    mockApi({
      "admin.me": me(["apps:read"]),
      "admin.apps.list": () => {
        throw new ApiFail("INTERNAL", 500, "Could not load apps.")
      },
    })
    renderApp("/settings/apps?embedded=1")

    expect(await screen.findByText("Could not load apps.")).toBeInTheDocument()
  })
})
