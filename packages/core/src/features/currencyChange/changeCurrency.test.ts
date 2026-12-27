import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../__testing__/sqlitePlatform"
import { loadChannels } from "../channels"
import { changeCurrency, planCurrencyChange } from "."
import { NOW, seed } from "./__testing__/seed"

describeOnTargets("changing a channel's default currency", (getDb) => {
  async function setup() {
    const db = getDb()
    const s = seed(db)
    const platform = sqlitePlatform(db)
    const ctx = async () => {
      const channel = (await loadChannels(platform)).find((c) => c.id === s.main)
      if (!channel) throw new Error("no channel")
      const actor = { type: "admin" as const, id: 1, permissions: new Set<string>() }
      return { platform, channel, lang: "en", actor, now: NOW, requestId: "req_1" }
    }
    return { ...s, ctx }
  }

  it("turns every amount and keeps the typed ones", async () => {
    const s = await setup()
    const lira = s.list("TRY", {
      follow_rule: '{"rate":30,"percent":0,"ending":null}',
      fx_source_price_list_id: s.usd,
    })
    s.variant("A", [
      [s.usd, "USD", 1000],
      [lira, "TRY", 35000],
    ])
    s.variant("B", [[s.usd, "USD", 200]])
    s.variant("C", [])
    s.shipping("typed", "flat", { amount: 500, currencies: { TRY: { amount: 5000 } } })
    s.shipping(
      "tiers",
      "weightTier",
      {
        tiers: [
          { upTo: 1000, amount: 100 },
          { upTo: null, amount: 300 },
        ],
        fallbackAmount: 0,
      },
      { minOrder: 2000, postalCodes: ["34*"] },
    )
    s.shipping("free", "flat", { amount: 0 })
    const cod = s.insert("payment_methods", {
      code: "cod",
      name: "Cash",
      position: 0,
      handler_code: "cashOnDelivery",
      handler_args: '{"fee":150}',
      enabled: 1,
    })
    s.insert("payment_method_channels", { payment_method_id: cod, channel_id: s.main })
    const promotion = s.insert("promotions", {
      public_id: "prm_1",
      name: "Ten off",
      enabled: 1,
      priority: 0,
      conditions: '[{"code":"minAmount","args":{"amount":5000}}]',
      actions:
        '[{"code":"orderPercent","args":{"bp":1000}},{"code":"orderAmount","args":{"amount":1000}}]',
      stackable: 0,
    })
    s.insert("promotion_channels", { promotion_id: promotion, channel_id: s.main })
    const setting = { scope: "channel", scope_id: s.main }
    s.insert("settings", {
      ...setting,
      key: "returns.rules",
      value: '{"restockingPercent":5,"shippingFee":400,"finalSaleTag":""}',
    })
    s.insert("settings", {
      ...setting,
      key: "shipping.options",
      value: JSON.stringify({
        packageWeight: 10,
        rules: [
          { id: "r1", name: "Hide", when: { minOrder: 100 } },
          { id: "r2", name: "All", when: {} },
        ],
      }),
    })
    s.insert("collections", {
      public_id: "col_1",
      position: 0,
      filters:
        '[{"code":"facetValues","args":{"match":"all","facetValueIds":[],"conditions":[{"field":"price","op":"less_than","value":"900"},{"field":"tag","op":"is","value":"7"}]}}]',
    })
    s.insert("markets", {
      public_id: "mkt_1",
      channel_id: s.main,
      name: "World",
      currency: "USD",
      lang: "en",
      enabled: 1,
    })

    const ctx = await s.ctx()
    const noRate = await planCurrencyChange(ctx, { currency: "TRY" })
    expect(noRate).toMatchObject({ rate: null, needsRate: true })
    await expect(changeCurrency(ctx, { currency: "TRY", version: 0 })).rejects.toMatchObject({
      code: "INVALID_CHANNEL",
    })
    const plan = await planCurrencyChange(ctx, { currency: "TRY", rate: 40 })
    expect(plan.missing).toEqual({
      count: 1,
      items: [{ productId: "prd_B", name: "Name B", sku: "B" }],
    })
    expect(plan.removal).toEqual({ markets: ["World"], giftCards: 0, storeCredits: 0 })
    expect(plan.priceList).toMatchObject({ follows: true })
    expect(plan.items.find((item) => item.id === "shm_typed")).toMatchObject({
      before: [500],
      after: [5000],
      typed: true,
    })
    expect(plan.items).toHaveLength(8)

    // someone else saved the channel first: nothing is written
    expect(await changeCurrency(ctx, { currency: "TRY", version: 7, rate: 40 })).toBe(false)
    const input = { currency: "TRY", version: 0, rate: 40, fillPrices: true, removeOld: true }
    expect(await changeCurrency(ctx, input)).toBe(true)

    expect(s.read("SELECT default_currency || currencies || settings_version FROM channels")).toBe(
      'TRY["TRY"]1',
    )
    expect(s.read("SELECT default_price_list_id FROM channels")).toBe(lira)
    expect(s.json("SELECT min_order_amounts FROM channels")).toEqual({ USD: 1000, TRY: 40000 })
    const price = (sku: string) =>
      s.read(`SELECT amount FROM prices WHERE price_list_id = ${lira}
        AND variant_id = (SELECT id FROM product_variants WHERE sku = '${sku}')`)
    expect([price("A"), price("B"), price("C")]).toEqual([35000, 8000, undefined])
    expect(s.read("SELECT count(*) FROM prices WHERE derived = 1")).toBe(0)
    expect(s.read(`SELECT follow_rule FROM price_lists WHERE id = ${lira}`)).toBeNull()
    const args = (name: string, column = "calculator_args") =>
      s.json(`SELECT ${column} FROM shipping_methods WHERE name = '${name}'`)
    expect(args("typed")).toEqual({ amount: 5000, currencies: { USD: { amount: 500 } } })
    expect(args("tiers")).toMatchObject({
      tiers: [
        { upTo: 1000, amount: 4000 },
        { upTo: null, amount: 12000 },
      ],
      fallbackAmount: 0,
    })
    expect(args("tiers", "checker_args")).toEqual({ minOrder: 80000, postalCodes: ["34*"] })
    expect(args("free")).toEqual({ amount: 0 })
    expect(s.json("SELECT handler_args FROM payment_methods")).toEqual({ fee: 6000 })
    expect(s.json("SELECT conditions FROM promotions")[0].args.amount).toBe(200000)
    expect(s.json("SELECT actions FROM promotions")).toEqual([
      { code: "orderPercent", args: { bp: 1000 } },
      { code: "orderAmount", args: { amount: 40000 } },
    ])
    const saved = (key: string) => s.json(`SELECT value FROM settings WHERE key = '${key}'`)
    expect(saved("returns.rules")).toMatchObject({ restockingPercent: 5, shippingFee: 16000 })
    expect(saved("shipping.options").rules[0].when).toEqual({ minOrder: 4000 })
    expect(s.json("SELECT filters FROM collections")[0].args.conditions).toMatchObject([
      { value: "36000" },
      { value: "7" },
    ])
    expect(s.read("SELECT enabled FROM markets")).toBe(0)
    expect(s.read("SELECT count(*) FROM audit_log WHERE action = 'channels:update'")).toBe(1)
  })

  it("makes a main list when there is none, and leaves unpriced products to the shop", async () => {
    const s = await setup()
    s.variant("A", [[s.usd, "USD", 1000]])
    expect(await changeCurrency(await s.ctx(), { currency: "EUR", version: 0, rate: 0.9 })).toBe(
      true,
    )
    expect(s.read("SELECT currencies FROM channels")).toBe('["EUR","USD","TRY"]')
    expect(
      s.read(
        `SELECT l.currency FROM price_lists l JOIN channels c ON c.default_price_list_id = l.id`,
      ),
    ).toBe("EUR")
    expect(s.read("SELECT count(*) FROM prices")).toBe(1)
  })

  it("refuses what another channel uses, and to remove a currency customers hold", async () => {
    const s = await setup()
    const method = s.shipping("shared", "flat", { amount: 500 })
    const link = { shipping_method_id: method, channel_id: s.channel("other") }
    s.insert("shipping_method_channels", link)
    const ctx = await s.ctx()
    const input = { currency: "TRY", version: 0, rate: 40, removeOld: true }
    await expect(changeCurrency(ctx, input)).rejects.toMatchObject({ code: "IN_USE" })
    getDb().prepare("DELETE FROM shipping_method_channels WHERE channel_id <> ?").run(s.main)
    getDb().pragma("foreign_keys = OFF")
    s.insert("store_credit_entries", {
      public_id: "sce_1",
      channel_id: s.main,
      customer_id: 1,
      amount: 100,
      currency: "USD",
      reason: "gift",
    })
    await expect(changeCurrency(ctx, input)).rejects.toThrow(/store credit/)
    expect(await changeCurrency(ctx, { ...input, removeOld: false })).toBe(true)
  })
})
