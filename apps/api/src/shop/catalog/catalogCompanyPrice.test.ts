import { createPriceList, reindexProduct, setPrices } from "@openmers/core"
import { describe, expect, it } from "vitest"
import { HOST, harness } from "./catalogHarness"

const NOW = 1_700_000_000_000

type Harness = Awaited<ReturnType<typeof harness>>

function adminCtx(h: Harness) {
  return {
    platform: h.platform,
    channel: h.channel,
    actor: {
      type: "admin" as const,
      id: 1,
      permissions: new Set<string>(["products:write", "prices:write"]),
    },
    now: NOW,
    requestId: "req_prices",
    lang: "en",
  }
}

async function signInCookie(h: Harness, email: string): Promise<string> {
  const call = (path: string, input: unknown) =>
    h.app.request(`http://${HOST}/rpc/shop/account/auth/${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    })
  expect((await call("signUp", { email, password: "correct-password-1" })).status).toBe(200)
  const payload = h.sqlite.write
    .prepare(
      "SELECT payload FROM outbox WHERE event = 'customer.verification_email' ORDER BY id DESC LIMIT 1",
    )
    .pluck()
    .get() as string
  const { token } = JSON.parse(payload) as { token: string }
  expect((await call("verifyEmail", { token })).status).toBe(200)
  const res = await call("signIn", { email, password: "correct-password-1" })
  expect(res.status).toBe(200)
  const cookie = res.headers.getSetCookie().find((c) => c.startsWith("om_s=")) ?? ""
  return cookie.split(";")[0] ?? ""
}

async function json(res: Response) {
  return (await res.json()) as Record<string, any>
}

describe("company price list on catalog reads", () => {
  it("member sees company price on product, list and search; guest and no-list customer see base", async () => {
    const h = await harness()
    const ctx = adminCtx(h)
    const run = (sql: string, ...args: unknown[]) => h.sqlite.write.prepare(sql).run(...args)
    const one = <T>(sql: string, ...args: unknown[]) =>
      h.sqlite.write
        .prepare(sql)
        .pluck()
        .get(...args) as T
    const variant = one<string>("SELECT public_id FROM product_variants LIMIT 1")

    const base = await createPriceList(ctx, {
      name: "Base",
      currency: "USD",
      type: "base",
      includesTax: false,
    })
    await setPrices(ctx, {
      priceListPublicId: base.publicId,
      items: [{ variantPublicId: variant, amount: 1000 }],
    })
    await reindexProduct(h.platform, h.product)

    const companyList = await createPriceList(ctx, {
      name: "Company",
      currency: "USD",
      type: "contract",
      priority: 10,
      includesTax: false,
    })
    await setPrices(ctx, {
      priceListPublicId: companyList.publicId,
      items: [{ variantPublicId: variant, amount: 700 }],
    })

    const memberCookie = await signInCookie(h, "member@example.com")
    const memberId = one<number>("SELECT id FROM customers WHERE email = ?", "member@example.com")
    const listId = one<number>(
      "SELECT id FROM price_lists WHERE public_id = ?",
      companyList.publicId,
    )
    run(
      `INSERT INTO companies (public_id, name, status, price_list_id, version, created_at, updated_at)
       VALUES ('com_member', 'Member Co', 'approved', ?, 0, ?, ?)`,
      listId,
      NOW,
      NOW,
    )
    const companyId = one<number>("SELECT id FROM companies WHERE public_id = 'com_member'")
    run(
      `INSERT INTO company_members (public_id, company_id, customer_id, role, created_at, updated_at)
       VALUES ('cmb_member', ?, ?, 'buyer', ?, ?)`,
      companyId,
      memberId,
      NOW,
      NOW,
    )
    const plainCookie = await signInCookie(h, "plain@example.com")

    const check = async (cookie?: string) => {
      const headers: Record<string, string> = cookie ? { cookie } : {}
      const product = await json(await h.get("product?slug=desk-lamp", headers))
      const list = await json(await h.get("list?limit=2", headers))
      const found = await json(await h.get("search?q=lam&limit=2", headers))
      return {
        variant: product.product.variants[0].prices[0]?.amount ?? null,
        productMin: product.product.price.min,
        cardMin: list.items[0].priceMin,
        cardMax: list.items[0].priceMax,
        foundMin: found.items[0].priceMin,
      }
    }

    expect(await check()).toEqual({
      variant: 1000,
      productMin: 1000,
      cardMin: 1000,
      cardMax: 1000,
      foundMin: 1000,
    })
    expect(await check(plainCookie)).toEqual({
      variant: 1000,
      productMin: 1000,
      cardMin: 1000,
      cardMax: 1000,
      foundMin: 1000,
    })
    expect(await check(memberCookie)).toEqual({
      variant: 700,
      productMin: 700,
      cardMin: 700,
      cardMax: 700,
      foundMin: 700,
    })

    const product = await h.get("product?slug=desk-lamp", { cookie: memberCookie })
    const list = await h.get("list?limit=2", { cookie: memberCookie })
    expect(product.headers.get("cache-control")).toBe("private, no-store")
    expect(list.headers.get("cache-control")).toBe("private, no-store")
  })

  it("sees a new company list immediately on product, list and search without waiting for the TTL", async () => {
    const h = await harness()
    const ctx = adminCtx(h)
    const run = (sql: string, ...args: unknown[]) => h.sqlite.write.prepare(sql).run(...args)
    const one = <T>(sql: string, ...args: unknown[]) =>
      h.sqlite.write
        .prepare(sql)
        .pluck()
        .get(...args) as T
    const variant = one<string>("SELECT public_id FROM product_variants LIMIT 1")

    const base = await createPriceList(ctx, {
      name: "Base",
      currency: "USD",
      type: "base",
      includesTax: false,
    })
    await setPrices(ctx, {
      priceListPublicId: base.publicId,
      items: [{ variantPublicId: variant, amount: 2500 }],
    })
    await reindexProduct(h.platform, h.product)

    const memberCookie = await signInCookie(h, "member@example.com")
    const memberId = one<number>("SELECT id FROM customers WHERE email = ?", "member@example.com")
    const baseId = one<number>("SELECT id FROM price_lists WHERE public_id = ?", base.publicId)
    run(
      `INSERT INTO companies (public_id, name, status, price_list_id, version, created_at, updated_at)
       VALUES ('com_member', 'Member Co', 'approved', ?, 0, ?, ?)`,
      baseId,
      NOW,
      NOW,
    )
    const companyId = one<number>("SELECT id FROM companies WHERE public_id = 'com_member'")
    run(
      `INSERT INTO company_members (public_id, company_id, customer_id, role, created_at, updated_at)
       VALUES ('cmb_member', ?, ?, 'buyer', ?, ?)`,
      companyId,
      memberId,
      NOW,
      NOW,
    )
    // Warm the in-memory commerce config while the company still points at the base list.
    const before = await json(await h.get("list?limit=2", { cookie: memberCookie }))
    expect(before.items[0].priceMin).toBe(2500)

    const setup = await h.app.request(`http://${HOST}/rpc/admin/setup/create`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Owner",
        email: "owner@example.com",
        password: "correct-password-1",
      }),
    })
    expect(setup.status).toBe(200)
    const login = await h.app.request(`http://${HOST}/rpc/admin/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "owner@example.com", password: "correct-password-1" }),
    })
    expect(login.status).toBe(200)
    const adminCookie =
      login.headers
        .getSetCookie()
        .find((c) => c.startsWith("om_a="))
        ?.split(";")[0] ?? ""
    const createdRes = await h.app.request(`http://${HOST}/rpc/admin/priceLists/create`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: adminCookie },
      body: JSON.stringify({
        name: "Company",
        currency: "USD",
        type: "contract",
        includesTax: false,
      }),
    })
    expect(createdRes.status).toBe(200)
    const created = await json(createdRes)
    const companyListId = created.publicId as string
    await setPrices(ctx, {
      priceListPublicId: companyListId,
      items: [{ variantPublicId: variant, amount: 1000 }],
    })
    const id = one<number>("SELECT id FROM price_lists WHERE public_id = ?", companyListId)
    run("UPDATE companies SET price_list_id = ? WHERE id = ?", id, companyId)

    const product = await json(await h.get("product?slug=desk-lamp", { cookie: memberCookie }))
    const list = await json(await h.get("list?limit=2", { cookie: memberCookie }))
    const found = await json(await h.get("search?q=lam&limit=2", { cookie: memberCookie }))
    expect(product.product.price.min).toBe(1000)
    expect(list.items[0].priceMin).toBe(1000)
    expect(found.items[0].priceMin).toBe(1000)
  })
})
