import { screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const role = (n: number, isSystem = false) => ({
  publicId: `rol_${n}`,
  code: isSystem ? "SuperAdmin" : `role_${n}`,
  name: isSystem ? "SuperAdmin" : `Role ${n}`,
  description: null,
  isSystem,
  permissions: isSystem ? [] : ["products:read", "roles:read"],
  assignmentCount: n,
  createdAt: 0,
  updatedAt: 0,
})

function handlers(permissions: string[]) {
  return {
    "admin.me": me(permissions),
    "admin.roles.list": () => [role(1, true), role(2)],
  }
}

describe("RolesPage", () => {
  it("lists roles with the system badge, permission and assignment counts", async () => {
    mockApi(handlers(["roles:read"]))
    renderApp("/settings/roles?embedded=1")

    expect(await screen.findByRole("link", { name: "SuperAdmin" })).toBeInTheDocument()
    expect(await screen.findByRole("link", { name: "Role 2" })).toBeInTheDocument()
    expect(await screen.findByText("System")).toBeInTheDocument()
    expect(screen.getByText("Permissions: 2 · Admins: 2")).toBeInTheDocument()
  })

  it("hides the create action without roles:write", async () => {
    mockApi(handlers(["roles:read"]))
    renderApp("/settings/roles?embedded=1")

    expect(await screen.findByRole("link", { name: "Role 2" })).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "New role" })).not.toBeInTheDocument()
  })

  it("shows the create action with roles:write", async () => {
    mockApi(handlers(["roles:read", "roles:write"]))
    renderApp("/settings/roles?embedded=1")

    expect(await screen.findByRole("link", { name: "New role" })).toBeInTheDocument()
  })
})
