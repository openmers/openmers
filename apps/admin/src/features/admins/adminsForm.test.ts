import { describe, expect, it } from "vitest"
import { buildInvite, emptyInvite, MAX_INVITE_ASSIGNMENTS } from "./adminsForm"

const draft = (id: number) => ({ id, roleId: "rol_1", channelId: null })

describe("buildInvite", () => {
  it("accepts the maximum number of assignments", () => {
    const assignments = Array.from({ length: MAX_INVITE_ASSIGNMENTS }, (_, id) => draft(id))
    const built = buildInvite({ ...emptyInvite, email: "new@example.com", assignments })
    expect(built.errors).toEqual({})
    expect(built.input.assignments).toHaveLength(MAX_INVITE_ASSIGNMENTS)
  })

  it("rejects more than 50 assignments inline", () => {
    const assignments = Array.from({ length: MAX_INVITE_ASSIGNMENTS + 1 }, (_, id) => draft(id))
    const built = buildInvite({ ...emptyInvite, email: "new@example.com", assignments })
    expect(built.errors.assignments).toBe("At most 50 assignments are allowed.")
  })
})
