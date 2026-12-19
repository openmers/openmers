import type { RoleAssignment } from "@openmers/core"
import { describe, expect, it } from "vitest"
import { assertGlobalAccess, hasGlobalAccess } from "./globalAccess"

type Context = Parameters<typeof hasGlobalAccess>[0]

const contextOf = (assignments: RoleAssignment[]) =>
  ({ admin: { assignments } }) as unknown as Context

const role = (channelId: number | null): RoleAssignment => ({
  roleCode: "editor",
  channelId,
  permissions: ["products:write"],
})

const procedure = { access: "products:write" as const }

describe("hasGlobalAccess", () => {
  it("throws UNAUTHENTICATED without admin or key assignments", () => {
    expect(() => hasGlobalAccess({} as Context, procedure)).toThrow(
      expect.objectContaining({ code: "UNAUTHENTICATED" }),
    )
  })

  it("is false for a procedure without a permission", () => {
    expect(hasGlobalAccess(contextOf([role(null)]), {})).toBe(false)
  })

  it("is false for a channel-bound assignment and the gate refuses it", () => {
    const context = contextOf([role(1)])
    expect(hasGlobalAccess(context, procedure)).toBe(false)
    expect(() => assertGlobalAccess(context, procedure)).toThrow(
      expect.objectContaining({ code: "FORBIDDEN" }),
    )
  })

  it("is true for a null-channel assignment", () => {
    const context = contextOf([role(null)])
    expect(hasGlobalAccess(context, procedure)).toBe(true)
    expect(() => assertGlobalAccess(context, procedure)).not.toThrow()
  })
})
