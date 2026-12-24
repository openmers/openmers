import { describe, expect, it } from "vitest"
import { isTypeLocked, NOTIFICATION_LABELS, NOTIFICATION_TYPE_ORDER } from "./notificationTypes"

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
    const others = NOTIFICATION_TYPE_ORDER.filter(
      (type) => !(LOCKED as readonly string[]).includes(type),
    )
    expect(others).toHaveLength(NOTIFICATION_TYPE_ORDER.length - LOCKED.length)
    for (const type of others) expect(isTypeLocked(type)).toBe(false)
  })
})

describe("notification type tables", () => {
  it("order and labels cover the same types", () => {
    expect([...NOTIFICATION_TYPE_ORDER].sort()).toEqual(Object.keys(NOTIFICATION_LABELS).sort())
    expect(new Set(NOTIFICATION_TYPE_ORDER).size).toBe(NOTIFICATION_TYPE_ORDER.length)
  })
})
