import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { ApiFail, me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const admins = () => [
  {
    publicId: "adm_1",
    name: "Ada",
    email: "ada@example.com",
    status: "active",
    assignments: [{ roleId: "rol_1", roleCode: "SuperAdmin", channelId: null }],
    createdAt: 0,
  },
  {
    publicId: "adm_2",
    name: "Grace",
    email: "grace@example.com",
    status: "invited",
    assignments: [{ roleId: "rol_2", roleCode: "editor", channelId: "chn_main" }],
    createdAt: 0,
  },
]

const channels = () => [
  { id: "chn_main", code: "main", defaultCurrency: "USD", defaultLang: "en", isDefault: true },
]

function handlers(permissions: string[]) {
  return {
    "admin.me": me(permissions),
    "admin.admins.list": admins,
    "admin.channels.list": channels,
    "admin.roles.list": () => [
      {
        publicId: "rol_2",
        code: "editor",
        name: "Editor",
        description: null,
        isSystem: false,
        permissions: [],
        assignmentCount: 1,
        createdAt: 0,
        updatedAt: 0,
      },
    ],
  }
}

describe("AdminsPage", () => {
  it("lists admins with status and assignments", async () => {
    mockApi(handlers(["admins:read", "channels:read"]))
    renderApp("/settings/admins?embedded=1")

    expect(await screen.findByRole("cell", { name: "Ada" })).toBeInTheDocument()
    expect(await screen.findByRole("cell", { name: "Grace" })).toBeInTheDocument()
    expect(await screen.findByText("SuperAdmin @ everywhere")).toBeInTheDocument()
    expect(await screen.findByText("editor @ main")).toBeInTheDocument()
    expect(await screen.findByText("Active")).toBeInTheDocument()
    expect(await screen.findByText("Invited")).toBeInTheDocument()
  })

  it("sorts by name on header click", async () => {
    mockApi(handlers(["admins:read"]))
    const user = userEvent.setup()
    renderApp("/settings/admins?embedded=1")
    await screen.findByRole("cell", { name: "Ada" })

    const names = () =>
      screen
        .getAllByRole("row")
        .slice(1)
        .map((row) => within(row).getAllByRole("cell")[0]?.textContent)

    await user.click(screen.getByRole("button", { name: "Name" }))
    expect(names()).toEqual(["Ada", "Grace"])
    await user.click(screen.getByRole("button", { name: "Name" }))
    expect(names()).toEqual(["Grace", "Ada"])
  })

  it("hides the invite action without admins:write", async () => {
    mockApi(handlers(["admins:read"]))
    renderApp("/settings/admins?embedded=1")

    expect(await screen.findByRole("cell", { name: "Ada" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Invite admin" })).not.toBeInTheDocument()
  })

  it("invites an admin with an optional initial assignment", async () => {
    const api = mockApi({
      ...handlers(["admins:read", "admins:write", "roles:read", "channels:read"]),
      "admin.invites.create": () => ({ ok: true, adminId: "adm_3" }),
    })
    const user = userEvent.setup()
    renderApp("/settings/admins?embedded=1")

    await user.click(await screen.findByRole("button", { name: "Invite admin" }))
    await user.type(await screen.findByLabelText("Email"), "new@example.com")
    await user.type(screen.getByLabelText("Name"), "New Admin")
    await user.click(screen.getByRole("button", { name: "Add assignment" }))
    await user.click(await screen.findByRole("combobox", { name: "Role" }))
    await user.click(await screen.findByRole("option", { name: "editor" }))
    await user.click(screen.getByRole("button", { name: "Send invite" }))

    await waitFor(() => expect(api.callsTo("admin.invites.create")).toHaveLength(1))
    expect(api.callsTo("admin.invites.create")[0]?.input).toEqual({
      email: "new@example.com",
      name: "New Admin",
      assignments: [{ roleId: "rol_2", channelId: null }],
    })
  })

  it("announces invite errors as alerts linked to their controls", async () => {
    mockApi(handlers(["admins:read", "admins:write", "roles:read", "channels:read"]))
    const user = userEvent.setup()
    renderApp("/settings/admins?embedded=1")

    await user.click(await screen.findByRole("button", { name: "Invite admin" }))
    await user.click(screen.getByRole("button", { name: "Send invite" }))

    expect(await screen.findByRole("alert")).toHaveTextContent("Email is required.")
    expect(screen.getByLabelText("Email")).toHaveAttribute("aria-describedby", "invite-email-error")
  })

  it("surfaces role and channel load failures and blocks sending", async () => {
    const rolesError = () => {
      throw new ApiFail("INTERNAL", 500)
    }
    mockApi({
      ...handlers(["admins:read", "admins:write", "roles:read", "channels:read"]),
      "admin.roles.list": rolesError,
      "admin.channels.list": rolesError,
    })
    const user = userEvent.setup()
    renderApp("/settings/admins?embedded=1")

    await user.click(await screen.findByRole("button", { name: "Invite admin" }))
    expect(await screen.findByText("Something went wrong on the server.")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Send invite" })).toBeDisabled()
  })

  it("disables Add assignment once 50 assignments exist", async () => {
    mockApi(handlers(["admins:read", "admins:write", "roles:read", "channels:read"]))
    const user = userEvent.setup()
    renderApp("/settings/admins?embedded=1")

    await user.click(await screen.findByRole("button", { name: "Invite admin" }))
    const add = await screen.findByRole("button", { name: "Add assignment" })
    for (let index = 0; index < 50; index++) fireEvent.click(add)

    await waitFor(() => expect(add).toBeDisabled())
  })

  it("links assignment errors to the role pickers", async () => {
    mockApi(handlers(["admins:read", "admins:write", "roles:read", "channels:read"]))
    const user = userEvent.setup()
    renderApp("/settings/admins?embedded=1")

    await user.click(await screen.findByRole("button", { name: "Invite admin" }))
    await user.type(await screen.findByLabelText("Email"), "new@example.com")
    await user.click(screen.getByRole("button", { name: "Add assignment" }))
    await user.click(screen.getByRole("button", { name: "Send invite" }))

    expect(await screen.findByRole("alert")).toHaveAttribute("id", "invite-assignments-error")
    expect(screen.getByRole("combobox", { name: "Role" })).toHaveAttribute(
      "aria-describedby",
      "invite-assignments-error",
    )
  })
})
