import { createPriceList, reindexProduct, setPrices } from "@openmers/core"
import { describe, expect, it } from "vitest"
import { HOST, harness } from "./catalogHarness"

const NOW = 1_700_000_000_000

async function signInCookie(h: Awaited<ReturnType<typeof harness>>): Promise<string> {
  const email = "multi@example.com"
  const call = (path: string, input: unknown) =>
    h.app.request(`http://${HOST}/rpc/shop/account/auth/${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    })
  await call("signUp", { email, password: "correct-password-1" })
  const payload = h.sqlite.write
    .prepare(
      "SELECT payload FROM outbox WHERE event = 'customer.verification_email' ORDER BY id DESC LIMIT 1",
    )
    .pluck()
    .get() as string
  await call("verifyEmail", { token: (JSON.parse(payload) as { token: string }).token })
  const res = await call("signIn", { email, password: "correct-password-1" })
  return (res.headers.getSetCookie().find((c) => c.startsWith("om_s=")) ?? "").split(";")[0] ?? ""
}

describe("catalog price for a customer in several companies", () => {
  it("uses the chosen company's list, base without a choice, rejects a foreign company", async () => {
    const h = await harness()
    const ctx = {
      platform: h.platform,
      channel: h.channel,
      actor: {
        type: "admin" as const,
        id: 1,
        permissions: new Set<string>(["products:write", "prices:write"]),
      },
      now: NOW,
      requestId: "req_multi",
      lang: "en",
    }
    const run = (sql: string, ...args: unknown[]) => h.sqlite.write.prepare(sql).run(...args)
    const one = <T>(sql: string, ...args: unknown[]) =>
      h.sqlite.write
        .prepare(sql)
        .pluck()
        .get(...args) as T
    const variant = one<string>("SELECT public_id FROM product_variants LIMIT 1")
    const makeList = async (name: string, type: "base" | "contract", amount: number) => {
      const list = await createPriceList(ctx, {
        name,
        currency: "USD",
        type,
        priority: type === "contract" ? 10 : undefined,
        includesTax: false,
      })
      await setPrices(ctx, {
        priceListPublicId: list.publicId,
        items: [{ variantPublicId: variant, amount }],
      })
      return one<number>("SELECT id FROM price_lists WHERE public_id = ?", list.publicId)
    }
    await makeList("Base", "base", 1000)
    const listA = await makeList("A", "contract", 700)
    const listB = await makeList("B", "contract", 900)
    await reindexProduct(h.platform, h.product)

    const cookie = await signInCookie(h)
    const customerId = one<number>("SELECT id FROM customers WHERE email = ?", "multi@example.com")
    for (const [key, listId] of [
      ["a", listA],
      ["b", listB],
    ] as const) {
      run(
        `INSERT INTO companies (public_id, name, status, price_list_id, version, created_at, updated_at)
         VALUES (?, ?, 'approved', ?, 0, ?, ?)`,
        `com_${key}`,
        `Co ${key}`,
        listId,
        NOW,
        NOW,
      )
      const companyId = one<number>("SELECT id FROM companies WHERE public_id = ?", `com_${key}`)
      run(
        `INSERT INTO company_members (public_id, company_id, customer_id, role, created_at, updated_at)
         VALUES (?, ?, ?, 'buyer', ?, ?)`,
        `cmb_${key}`,
        companyId,
        customerId,
        NOW,
        NOW,
      )
    }
    run(
      `INSERT INTO companies (public_id, name, status, version, created_at, updated_at)
       VALUES ('com_other', 'Other', 'approved', 0, ?, ?)`,
      NOW,
      NOW,
    )

    const product = (company?: string) =>
      h.get(`product?slug=desk-lamp${company ? `&company=${company}` : ""}`, { cookie })
    const min = async (company?: string) =>
      (((await (await product(company)).json()) as { product: { price: { min: number } } }).product
        .price.min as number) ?? null

    expect(await min()).toBe(1000)
    expect(await min("com_a")).toBe(700)
    expect(await min("com_b")).toBe(900)
    expect((await product("com_other")).status).not.toBe(200)
  })
})
