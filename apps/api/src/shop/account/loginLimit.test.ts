import { afterEach, expect, it } from "vitest"
import { commerceHarness, signedIn } from "../checkout/testHarness"
import { customerLoginEmailKey } from "./auth"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

it("limits shop sign-in per normalized e-mail; known and unknown addresses behave alike", async () => {
  const h = await commerceHarness(closers)
  await signedIn(h, "known@example.com")
  const buckets: string[] = []
  // Refuse only the per-address bucket, so the per-client middleware bucket never trips first.
  h.platform.rateLimit = async (key) => {
    buckets.push(key)
    return key.startsWith("customerLogin:email:") ? { ok: false, retryAfter: 30 } : { ok: true }
  }
  const anon = h.client()
  const answers = []
  for (const email of ["Known@Example.COM", "ghost@example.com"]) {
    const res = await anon.call("shop/account/auth/signIn", { email, password: "wrong-pass-1" })
    expect(res.status).toBe(429)
    answers.push(res.json)
  }
  expect(answers[0]).toEqual(answers[1])
  expect(answers[0]).toMatchObject({ code: "RATE_LIMITED" })
  expect(buckets).toContain("customerLogin:email:known@example.com")
  expect(buckets).toContain("customerLogin:email:ghost@example.com")
  expect(customerLoginEmailKey("  Ada@X.COM ")).toBe("customerLogin:email:ada@x.com")
})
