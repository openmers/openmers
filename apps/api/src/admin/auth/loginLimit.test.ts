import { expect, it } from "vitest"
import { harness } from "../apiKeys/apiKeys.testUtils"
import { adminLoginEmailKey } from "."

it("limits sign-in per normalized e-mail; known and unknown addresses behave alike", async () => {
  const h = await harness()
  await h.loginOwner()
  const buckets: string[] = []
  // Refuse only the per-address bucket, so the per-client middleware bucket never trips first.
  h.platform.rateLimit = async (key) => {
    buckets.push(key)
    return key.startsWith("adminLogin:email:") ? { ok: false, retryAfter: 30 } : { ok: true }
  }
  for (const email of ["Owner@Example.COM", "ghost@example.com"]) {
    const res = await h.post("auth/login", { email, password: "wrong-password-1" })
    expect(res.status).toBe(429)
    expect(await res.json()).toMatchObject({ code: "RATE_LIMITED" })
  }
  expect(buckets).toContain("adminLogin:email:owner@example.com")
  expect(buckets).toContain("adminLogin:email:ghost@example.com")
  expect(adminLoginEmailKey("  Ada@X.COM ")).toBe("adminLogin:email:ada@x.com")
})
