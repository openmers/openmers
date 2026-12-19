import { describe, expect, it } from "vitest"
import {
  buildCreate,
  buildUpdate,
  type RoleDetail,
  type RoleFormValues,
  samePermissions,
  toValues,
} from "./rolesForm"

const baseRole = (overrides: Partial<RoleDetail> = {}): RoleDetail => ({
  publicId: "rol_1",
  code: "editor",
  name: "Editor",
  description: "Store editor",
  isSystem: false,
  permissions: ["products:read"],
  assignmentCount: 0,
  createdAt: 0,
  updatedAt: 0,
  ...overrides,
})

const values = (overrides: Partial<RoleFormValues> = {}): RoleFormValues => ({
  code: "editor",
  name: "Editor",
  description: "",
  permissions: [],
  ...overrides,
})

describe("buildCreate code regex", () => {
  it("accepts a trimmed letter-first code up to 64 characters", () => {
    for (const code of ["a", "Editor", "role_1", "role-1", "A".repeat(64)]) {
      expect(buildCreate(values({ code })).errors.code).toBeUndefined()
    }
    expect(buildCreate(values({ code: "  editor  " })).input.code).toBe("editor")
  })

  it("rejects empty, non-letter-first, illegal characters and over-64 codes", () => {
    expect(buildCreate(values({ code: "  " })).errors.code).toBe("Code is required.")
    for (const code of ["1editor", "_editor", "-editor", "edit or", "editor!", "A".repeat(65)]) {
      expect(buildCreate(values({ code })).errors.code).toBe(
        "Use letters, digits, `_` or `-`, starting with a letter (max 64).",
      )
    }
  })
})

describe("name and description limits", () => {
  it("requires a name and caps it at 100 characters", () => {
    expect(buildCreate(values({ name: "   " })).errors.name).toBe("Name is required.")
    expect(buildCreate(values({ name: "n".repeat(100) })).errors.name).toBeUndefined()
    expect(buildCreate(values({ name: "n".repeat(101) })).errors.name).toBe(
      "Name must be at most 100 characters.",
    )
  })

  it("caps the description at 500 characters", () => {
    expect(buildCreate(values({ description: "d".repeat(500) })).errors.description).toBeUndefined()
    expect(buildCreate(values({ description: "d".repeat(501) })).errors.description).toBe(
      "Description must be at most 500 characters.",
    )
  })

  it("trims name/description and sends an empty description as null", () => {
    const built = buildCreate(values({ name: "  Editor ", description: "   " }))
    expect(built.errors).toEqual({})
    expect(built.input).toEqual({
      code: "editor",
      name: "Editor",
      description: null,
      permissions: [],
    })
    expect(buildCreate(values({ description: "  Store editor  " })).input.description).toBe(
      "Store editor",
    )
  })

  it("validation reads the code only on create and never on update", () => {
    expect(buildCreate(values({ code: "" })).errors.code).toBe("Code is required.")
    expect(buildUpdate(baseRole(), values({ code: "" })).errors.code).toBeUndefined()
  })
})

describe("update and changed-permission detection", () => {
  it("builds the patch without the code and sends null for an empty description", () => {
    const update = buildUpdate(baseRole(), values({ name: "  Team ", description: "" }))
    expect(update.errors).toEqual({})
    expect(update.input).toEqual({
      publicId: "rol_1",
      patch: { name: "Team", description: null },
    })
  })

  it("compares permission sets order-insensitively", () => {
    expect(samePermissions(["a", "b"], ["b", "a"])).toBe(true)
    expect(samePermissions(["a"], ["a", "b"])).toBe(false)
    expect(samePermissions(["a", "b"], ["a", "a"])).toBe(false)
    expect(samePermissions(["a", "a"], ["a", "b"])).toBe(false)
    expect(samePermissions(["a", "a", "b"], ["a", "b", "b"])).toBe(false)
    expect(samePermissions(["b", "a", "a"], ["a", "b", "a"])).toBe(true)
    expect(samePermissions([], [])).toBe(true)
  })

  it("reports changed permissions and keeps the full selected set", () => {
    const changed = buildUpdate(
      baseRole({ permissions: ["products:read"] }),
      values({ permissions: ["roles:read", "products:read"] }),
    )
    expect(changed.permissionsChanged).toBe(true)
    expect(changed.permissions).toEqual(["roles:read", "products:read"])

    const reordered = buildUpdate(
      baseRole({ permissions: ["products:read", "roles:read"] }),
      values({ permissions: ["roles:read", "products:read"] }),
    )
    expect(reordered.permissionsChanged).toBe(false)

    const unchanged = buildUpdate(baseRole(), values({ permissions: ["products:read"] }))
    expect(unchanged.permissionsChanged).toBe(false)
  })
})

describe("toValues", () => {
  it("turns a null description into an empty editable value and copies permissions", () => {
    const role = baseRole({ description: null, permissions: ["products:read"] })
    const mapped = toValues(role)
    expect(mapped).toEqual({
      code: "editor",
      name: "Editor",
      description: "",
      permissions: ["products:read"],
    })
    expect(mapped.permissions).not.toBe(role.permissions)
  })
})
