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
})
