import { describe, expect, it } from "vitest"
import { isTypeLocked, NOTIFICATION_GROUPS, NOTIFICATION_LABELS } from "./notificationTypes"

const listed = Object.values(NOTIFICATION_GROUPS).flatMap((groups) =>
  groups.flatMap(({ types }) => types),
)

const LOCKED = [
  "password_reset",
  "verification_email",
  "email_confirm",
  "order_link",
  "export_ready",
  "admin_invite",
  "admin_password_reset",
  "admin_email_changed",
] as const

describe("isTypeLocked", () => {
  it.each(LOCKED)("locks %s", (type) => {
    expect(isTypeLocked(type)).toBe(true)
  })

  it("leaves every other type unlocked", () => {
    const others = listed.filter((type) => !(LOCKED as readonly string[]).includes(type))
    expect(others).toHaveLength(listed.length - LOCKED.length)
    for (const type of others) expect(isTypeLocked(type)).toBe(false)
  })
})

describe("notification type tables", () => {
  it("every type is on one of the pages, once", () => {
    expect([...listed].sort()).toEqual(Object.keys(NOTIFICATION_LABELS).sort())
    expect(new Set(listed).size).toBe(listed.length)
  })
})
