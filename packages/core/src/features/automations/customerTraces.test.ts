import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { anonymizeCustomer, exportCustomerData, mergeCustomers } from "../customers"
import { NOW, one, run } from "../notify/__testing__/notifyHarness"
import { automationSetup, DAY, HOUR } from "./__testing__/setup"
import { recordProductView } from "./index"

async function seen(getDb: Parameters<typeof automationSetup>[0]) {
  const t = await automationSetup(getDb, 2)
  const id = (n: number) =>
    Number(one(t.db, `SELECT id FROM customers WHERE public_id = 'cus_mail${n}'`))
  const item = String(one(t.db, "SELECT public_id FROM product_variants ORDER BY id LIMIT 1"))
  const view = (n: number, at = NOW + 1) =>
    recordProductView(t.platform, { customerId: id(n), channelId: t.channelId, item }, at)
  const views = () => one(t.db, "SELECT count(*) FROM customer_product_views")
  return { ...t, id, view, views }
}

describeOnTargets("what automations keep about a customer", (getDb) => {
  it("remembers a viewed product only for an automation that is on and a customer who agreed", async () => {
    const t = await seen(getDb)
    await t.view(1)
    expect(t.views()).toBe(0)
    await t.on("browse")
    run(
      t.db,
      "UPDATE customer_consent_state SET status = 'withdrawn' WHERE customer_id = ?",
      t.id(2),
    )
    await t.view(1)
    await t.view(1, NOW + 2)
    await t.view(2)
    expect(t.views()).toBe(1)
    expect(await t.at(NOW + 25 * HOUR)).toHaveLength(1)
  })

  it("is in the copy of the data, follows a merge and goes with the account", async () => {
    const t = await seen(getDb)
    await t.on("browse")
    await t.view(1)
    await t.at(NOW + 25 * HOUR)
    const { channelId, platform } = t
    const copy = () => exportCustomerData(platform, { customerId: t.id(2), channelId, now: NOW })
    expect(await copy()).toMatchObject({ automationMessages: [], viewedProducts: [] })
    run(t.db, "INSERT OR IGNORE INTO customer_channels SELECT id, ?, 1 FROM customers", channelId)
    await mergeCustomers(platform, {
      keepPublicId: "cus_mail2",
      mergePublicId: "cus_mail1",
      channelId,
      now: NOW + 2 * DAY,
    })
    expect(await copy()).toMatchObject({
      automationMessages: [{ subject: "Did you see something you like?" }],
      viewedProducts: [{ viewedAt: NOW + 1 }],
    })
    await anonymizeCustomer(platform, { customerPublicId: "cus_mail2", channelId, now: NOW + DAY })
    expect(t.views()).toBe(0)
    expect(one(t.db, "SELECT count(*) FROM automation_runs")).toBe(0)
  })
})
