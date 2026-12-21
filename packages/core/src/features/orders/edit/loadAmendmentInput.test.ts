import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { NOW, stockSeed } from "./__testing__/stockSeed"
import { loadAmendmentInput } from "./loadAmendmentInput"

describeOnTargets("loadAmendmentInput pricing", (getDb) => {
  it("prices an added line from the order customer's lists at the added quantity", async () => {
    const { ctx, run, one, ink, order } = await stockSeed(getDb)
    const channelId = ctx.channelId
    const list = (publicId: string, type: string) =>
      run(
        `INSERT INTO price_lists (public_id, name, channel_id, currency, type, priority,
           includes_tax, status, created_at, updated_at)
         VALUES (?, ?, ?, 'USD', ?, 0, 0, 'active', ?, ?)`,
        publicId,
        publicId,
        channelId,
        type,
        NOW,
        NOW,
      )
    const price = (listId: number, amount: number, minQty = 1) =>
      run(
        `INSERT INTO prices (price_list_id, variant_id, min_qty, amount, currency, created_at,
           updated_at) VALUES (?, ?, ?, ?, 'USD', ?, ?)`,
        listId,
        ink,
        minQty,
        amount,
        NOW,
        NOW,
      )
    // base 500 (seed), base tier 400 from 3 units, another company's contract list at 100
    price(Number(one("SELECT id FROM price_lists WHERE public_id = 'pl_st'")), 400, 3)
    price(list("pl_other", "contract"), 100)

    const load = () =>
      loadAmendmentInput(ctx.platform, {
        orderPublicId: "ord_st",
        channelId,
        now: NOW + 1,
        edits: [{ kind: "add", variantId: "var_ink", quantity: 3 }],
      })
    expect((await load())?.variants[0]?.unitPriceGross).toBe(400)

    // the order's own company contract list applies
    const mine = list("pl_mine", "contract")
    price(mine, 300)
    const company = run(
      `INSERT INTO companies (public_id, name, status, price_list_id, created_at, updated_at)
       VALUES ('cmp_st', 'Acme', 'approved', ?, ?, ?)`,
      mine,
      NOW,
      NOW,
    )
    run(
      `INSERT INTO company_members (public_id, company_id, customer_id, role, created_at,
         updated_at) VALUES ('cmm_st', ?, (SELECT customer_id FROM orders WHERE id = ?), 'buyer',
         ?, ?)`,
      company,
      order,
      NOW,
      NOW,
    )
    run("UPDATE orders SET company_id = ? WHERE id = ?", company, order)
    expect((await load())?.variants[0]?.unitPriceGross).toBe(300)
  })

  it("taxes an added line at the order customer's group rate", async () => {
    const { ctx, run } = await stockSeed(getDb)
    const zone = run(
      "INSERT INTO zones (public_id, name, created_at, updated_at) VALUES ('zon_st', 'Z', ?, ?)",
      NOW,
      NOW,
    )
    run("UPDATE channels SET default_tax_zone_id = ? WHERE id = ?", zone, ctx.channelId)
    const group = run(
      `INSERT INTO customer_groups (public_id, name, kind, affects_commerce, created_at, updated_at)
       VALUES ('cgr_st', 'B2B', 'manual', 1, ?, ?)`,
      NOW,
      NOW,
    )
    run(
      `INSERT INTO customer_group_members (group_id, customer_id, source, added_at)
       VALUES (?, (SELECT id FROM customers WHERE public_id = 'cus_st'), 'manual', ?)`,
      group,
      NOW,
    )
    for (const [publicId, groupId, rateBp] of [
      ["txr_std", null, 2000],
      ["txr_grp", group, 0],
    ] as const) {
      run(
        `INSERT INTO tax_rates (public_id, zone_id, tax_category_id, customer_group_id, rate_bp,
           created_at, updated_at) VALUES (?, ?, (SELECT id FROM tax_categories WHERE code = 'std'),
           ?, ?, ?, ?)`,
        publicId,
        zone,
        groupId,
        rateBp,
        NOW,
        NOW,
      )
    }
    const input = await loadAmendmentInput(ctx.platform, {
      orderPublicId: "ord_st",
      channelId: ctx.channelId,
      now: NOW + 1,
      edits: [{ kind: "add", variantId: "var_ink", quantity: 1 }],
    })
    expect(input?.variants[0]?.taxRateBp).toBe(0)
  })

  it("prices an added line by the resolved list's tax mode, not the channel's", async () => {
    const { ctx, run, ink, order } = await stockSeed(getDb)
    const zone = run(
      "INSERT INTO zones (public_id, name, created_at, updated_at) VALUES ('zon_st', 'Z', ?, ?)",
      NOW,
      NOW,
    )
    run(
      "UPDATE channels SET prices_include_tax = 1, default_tax_zone_id = ? WHERE id = ?",
      zone,
      ctx.channelId,
    )
    run("UPDATE price_lists SET includes_tax = 1 WHERE public_id = 'pl_st'")
    run(
      `INSERT INTO tax_rates (public_id, zone_id, tax_category_id, rate_bp, created_at, updated_at)
       VALUES ('txr_std', ?, (SELECT id FROM tax_categories WHERE code = 'std'), 2000, ?, ?)`,
      zone,
      NOW,
      NOW,
    )
    // tax-exclusive B2B contract list on a tax-inclusive channel
    const b2b = run(
      `INSERT INTO price_lists (public_id, name, channel_id, currency, type, priority,
         includes_tax, status, created_at, updated_at)
       VALUES ('pl_b2b', 'b2b', ?, 'USD', 'contract', 0, 0, 'active', ?, ?)`,
      ctx.channelId,
      NOW,
      NOW,
    )
    run(
      `INSERT INTO prices (price_list_id, variant_id, min_qty, amount, currency, created_at,
         updated_at) VALUES (?, ?, 1, 1000, 'USD', ?, ?)`,
      b2b,
      ink,
      NOW,
      NOW,
    )
    const company = run(
      `INSERT INTO companies (public_id, name, status, price_list_id, created_at, updated_at)
       VALUES ('cmp_st', 'Acme', 'approved', ?, ?, ?)`,
      b2b,
      NOW,
      NOW,
    )
    run(
      `INSERT INTO company_members (public_id, company_id, customer_id, role, created_at,
         updated_at) VALUES ('cmm_st', ?, (SELECT customer_id FROM orders WHERE id = ?), 'buyer',
         ?, ?)`,
      company,
      order,
      NOW,
      NOW,
    )
    run("UPDATE orders SET company_id = ? WHERE id = ?", company, order)

    const input = await loadAmendmentInput(ctx.platform, {
      orderPublicId: "ord_st",
      channelId: ctx.channelId,
      now: NOW + 1,
      edits: [{ kind: "add", variantId: "var_ink", quantity: 1 }],
    })
    expect(input?.variants[0]).toMatchObject({
      unitPriceNet: 1000,
      unitPriceGross: 1200,
      taxRateBp: 2000,
      includesTax: false,
    })
  })
})
