import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { NOW, one, run } from "../notify/__testing__/notifyHarness"
import { automationSetup, DAY, HOUR } from "./__testing__/setup"
import { deleteAutomation, duplicateAutomation, listAutomations, updateAutomation } from "./index"

describeOnTargets("automations", (getDb) => {
  it("walks a new subscriber through the series, once, and stops the reminder after an order", async () => {
    const t = await automationSetup(getDb, 5)
    t.consent(1, NOW - 2 * HOUR)
    const { id } = await t.on("series")
    t.consent(2, NOW + 1)
    t.consent(3, NOW + 1)
    t.consent(4, NOW + 1, "import")
    // A subscriber of long ago ticks the box again.
    t.consent(5, NOW - 400 * DAY)
    t.consent(5, NOW + 1)

    expect(await t.at(NOW + HOUR)).toEqual([
      "m2@x.test Welcome! Here is a discount for you",
      "m3@x.test Welcome! Here is a discount for you",
    ])
    expect(await t.at(NOW + 2 * HOUR)).toEqual([])
    expect(await t.at(NOW + 26 * HOUR)).toHaveLength(2)
    t.order(3, NOW + 30 * HOUR)
    expect(await t.at(NOW + 80 * HOUR)).toEqual(["m2@x.test Do not forget your discount"])
    expect(await t.at(NOW + 200 * HOUR)).toEqual([])

    const { figures, messages } = await t.get(id, NOW + 200 * HOUR)
    expect(figures.sent).toBe(5)
    expect(messages.map((message) => message.figures.sent)).toEqual([2, 2, 1])
    expect(t.sent[0]?.html).toContain("/discount/HELLO10?utm_source=email")
    expect(t.sent[0]?.html).toContain("Code: HELLO10")
    expect(t.sent[0]?.headers).toHaveProperty("List-Unsubscribe")
  })

  it("thanks for the first and the second order, each with its own message", async () => {
    const t = await automationSetup(getDb, 3)
    await t.on("thanks")
    t.order(1, NOW - 100 * DAY)
    t.order(1, NOW + 1)
    t.order(2, NOW + 1)
    t.order(3, NOW + 1, "cancelled")
    expect((await t.at(NOW + DAY + HOUR)).sort()).toEqual([
      "m1@x.test Good to see you again",
      "m2@x.test Thank you for your order",
    ])
    expect(await t.at(NOW + 2 * DAY)).toEqual([])
  })

  it("wins a customer back again after another order and another silence", async () => {
    const t = await automationSetup(getDb)
    // Turned on when the first silence is about to be long enough; the other one is long over.
    t.order(1, NOW - 60 * DAY + HOUR)
    t.order(2, NOW - 90 * DAY)
    await t.on("win_back")
    expect(await t.at(NOW + 2 * HOUR)).toEqual(["m1@x.test We have missed you"])
    t.order(1, NOW + DAY)
    expect(await t.at(NOW + 30 * DAY)).toEqual([])
    expect(await t.at(NOW + 61 * DAY + HOUR)).toEqual(["m1@x.test We have missed you"])
  })

  it("writes about a cart once, and leaves the checkout to its own automation", async () => {
    const t = await automationSetup(getDb, 3)
    await t.on("cart")
    t.cart(1, NOW + 1)
    t.cart(2, NOW + 1, "m2@x.test")
    expect(await t.at(NOW + 5 * HOUR)).toEqual([])
    await t.on("checkout", {}, NOW + 5 * HOUR)
    expect((await t.at(NOW + 11 * HOUR)).sort()).toEqual([
      "m1@x.test You left something in your cart",
      "m2@x.test Complete your order",
    ])
    expect(await t.at(NOW + 60 * HOUR)).toEqual([])
    expect(one(t.db, "SELECT count(*) FROM carts WHERE reminded_at IS NOT NULL")).toBe(2)
  })

  it("follows a product view that led to nothing, at most once a week", async () => {
    const t = await automationSetup(getDb, 3)
    await t.on("browse")
    const view = (customer: number, at: number) =>
      run(
        t.db,
        `INSERT OR REPLACE INTO customer_product_views (customer_id, channel_id, product_id, viewed_at)
         SELECT id, ?, (SELECT min(id) FROM products), ? FROM customers WHERE public_id = ?`,
        t.channelId,
        at,
        `cus_mail${customer}`,
      )
    view(1, NOW + 1)
    view(2, NOW + 1)
    t.cart(2, NOW + HOUR)
    expect(await t.at(NOW + 25 * HOUR)).toEqual(["m1@x.test Did you see something you like?"])
    view(1, NOW + 30 * HOUR)
    expect(await t.at(NOW + 60 * HOUR)).toEqual([])
  })

  it("welcomes who joins a group from now on, not who is in it already", async () => {
    const t = await automationSetup(getDb, 2)
    run(
      t.db,
      `INSERT INTO customer_groups (public_id, name, kind, affects_commerce, created_at, updated_at)
       VALUES ('grp_vip', 'VIP', 'manual', 0, 1, 1)`,
    )
    const join = (customer: number) =>
      run(
        t.db,
        `INSERT INTO customer_group_members (group_id, customer_id, source, added_at)
         SELECT (SELECT id FROM customer_groups WHERE public_id = 'grp_vip'), id, 'manual', 1
         FROM customers WHERE public_id = ?`,
        `cus_mail${customer}`,
      )
    join(1)
    await expect(t.on("vip")).rejects.toMatchObject({ code: "INVALID_STATE" })
    await t.on("vip", { group: "grp_vip" })
    expect(await t.at(NOW + HOUR)).toEqual([])
    join(2)
    expect(await t.at(NOW + 2 * HOUR)).toEqual(["m2@x.test You are one of our best customers"])
    expect(await t.at(NOW + 3 * HOUR)).toEqual([])
  })

  it("congratulates once a year, from a customer field it brings along", async () => {
    const t = await automationSetup(getDb, 2)
    await t.on("birthday")
    expect(one(t.db, "SELECT type FROM field_definitions WHERE key = 'birth_date'")).toBe("date")
    const today = new Date(NOW).toISOString().slice(4, 10)
    run(
      t.db,
      `UPDATE customers SET custom_fields = ? WHERE public_id = 'cus_mail1'`,
      JSON.stringify({ birth_date: `1990${today}` }),
    )
    expect(await t.at(NOW)).toEqual(["m1@x.test Happy birthday!"])
    expect(await t.at(NOW + HOUR)).toEqual([])
    expect(await t.at(NOW + 366 * DAY)).toHaveLength(1)
  })

  it("keeps the figures of a changed message, and ends every way when it is turned off", async () => {
    const t = await automationSetup(getDb, 2)
    const { id, messages } = await t.on("series")
    t.consent(1, NOW + 1)
    await t.at(NOW + HOUR)
    const [first, , last] = messages
    if (!first || !last) throw new Error("messages")
    const changed = await updateAutomation(t.ctx(NOW + HOUR), id, {
      messages: [{ ...first, subject: "Hello {{first_name}}" }, last],
    })
    expect(changed.messages.map(({ figures }) => figures.sent)).toEqual([1, 0])
    await updateAutomation(t.ctx(NOW + 2 * HOUR), id, { enabled: false })
    await updateAutomation(t.ctx(NOW + 3 * HOUR), id, { enabled: true })
    expect(await t.at(NOW + 100 * HOUR)).toEqual([])

    const copy = await duplicateAutomation(t.ctx(), id)
    expect(copy).toMatchObject({ name: `${changed.name} (copy)`, enabled: false })
    expect(copy.messages).toHaveLength(2)
    await deleteAutomation(t.ctx(), id)
    expect(one(t.db, "SELECT count(*) FROM automation_runs")).toBe(0)
    expect(
      (await listAutomations(t.platform, t.channelId, { days: 30, now: NOW })).map((a) => a.id),
    ).toEqual([copy.id])
  })

  it("does not turn on what could not go out", async () => {
    const t = await automationSetup(getDb)
    const { id, messages } = await t.on("welcome")
    const [first] = messages
    if (!first) throw new Error("message")
    const save = (more: object) =>
      updateAutomation(t.ctx(), id, { messages: [{ ...first, ...more }] })
    await expect(save({ subject: " " })).rejects.toMatchObject({ code: "INVALID_STATE" })
    await expect(
      save({ blocks: [{ type: "discount", title: "x", text: "", code: "" }] }),
    ).rejects.toThrow("choose the discount code")
    await expect(
      save({ blocks: [{ type: "button", label: "x", url: "javascript:alert(1)" }] }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" })
    const { messages: kept } = await save({
      blocks: [{ type: "text", html: "<p>a</p><script>1</script>" }],
    })
    expect(kept[0]?.blocks).toEqual([{ type: "text", html: "<p>a</p>" }])
  })
})
