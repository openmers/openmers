import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { count, promoHarness } from "./__testing__/harness"
import { createPromotion } from "./createPromotion"
import { getPromotion } from "./getPromotion"
import { listPromotions } from "./listPromotions"
import { setPromotionChannels } from "./setPromotionChannels"
import { updatePromotion } from "./updatePromotion"

const ACTION = { code: "linePercent", args: { bp: 1000 } }

describeOnTargets("promotion admin", (getDb) => {
  it("create links the caller's channel, stores validated rules and audits", async () => {
    const s = await promoHarness(getDb())
    const created = await createPromotion(s.ctx, {
      name: " Summer ",
      actions: [ACTION],
    })
    expect(created.publicId).toMatch(/^prm_/)
    expect(created.version).toBe(0)
    const detail = await getPromotion(s.ctx, created.publicId)
    expect(detail).toMatchObject({
      name: "Summer",
      enabled: true,
      channelIds: [s.channelA.publicId],
    })
    expect(detail?.actions).toEqual([ACTION])
    expect(count(getDb(), "audit_log", "action = 'promotions:write'")).toBe(1)
    expect(count(getDb(), "outbox", "event = 'promotion.changed'")).toBe(1)
  })

  it("create rejects an unknown condition or invalid action arguments", async () => {
    const s = await promoHarness(getDb())
    await expect(
      createPromotion(s.ctx, { name: "x", conditions: [{ code: "nope" }] }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" })
    await expect(
      createPromotion(s.ctx, {
        name: "x",
        actions: [{ code: "linePercent", args: { bp: 0 } }],
      }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" })
    expect(count(getDb(), "promotions")).toBe(0)
  })

  it("names customers and the bought and got products by public id too", async () => {
    const s = await promoHarness(getDb())
    const db = getDb()
    db.exec(`INSERT INTO products (id, public_id, created_at, updated_at) VALUES (41, 'prd_a', 0, 0), (42, 'prd_b', 0, 0);
      INSERT INTO customers (id, public_id, email, email_normalized, source, created_at, updated_at)
      VALUES (43, 'cus_a', 'a@example.com', 'a@example.com', 'checkout', 0, 0);`)
    const rules = {
      conditions: [{ code: "customers", args: { customerIds: ["cus_a"] } }],
      actions: [
        {
          code: "buyXGetY",
          args: {
            buyProductIds: ["prd_a"],
            buyQuantity: 2,
            getProductIds: ["prd_b"],
            getQuantity: 1,
            bp: 10_000,
          },
        },
      ],
    }
    const { publicId } = await createPromotion(s.ctx, {
      name: "x",
      ...rules,
      combinesWith: ["shipping"],
    })
    const row = db.prepare("SELECT conditions, actions FROM promotions").get() as {
      conditions: string
      actions: string
    }
    expect(JSON.parse(row.conditions)[0].args).toEqual({ customerIds: [43] })
    expect(JSON.parse(row.actions)[0].args).toMatchObject({
      buyProductIds: [41],
      getProductIds: [42],
    })
    expect(await getPromotion(s.ctx, publicId)).toMatchObject({
      ...rules,
      combinesWith: ["shipping"],
    })
  })

  it("names products by public id outside and stores the row id the cart compares", async () => {
    const s = await promoHarness(getDb())
    const db = getDb()
    db.prepare(
      `INSERT INTO collections (public_id, position, created_at, updated_at) VALUES ('col_1', 0, 0, 0)`,
    ).run()
    const id = db.prepare("SELECT id FROM collections").pluck().get()
    const action = (collectionIds: unknown[]) => ({
      code: "linePercent",
      args: { collectionIds, bp: 1000 },
    })
    const { publicId } = await createPromotion(s.ctx, { name: "x", actions: [action(["col_1"])] })
    const stored = () =>
      JSON.parse(String(db.prepare("SELECT actions FROM promotions").pluck().get()))
    expect(stored()).toEqual([action([id])])
    expect((await getPromotion(s.ctx, publicId))?.actions).toEqual([action(["col_1"])])
    await expect(
      updatePromotion(s.ctx, { publicId, version: 0, patch: { actions: [action(["col_no"])] } }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" })
    // a deleted record stays in the list, so the rule does not widen to every product
    db.prepare("DELETE FROM collections").run()
    const detail = await getPromotion(s.ctx, publicId)
    expect(detail?.actions).toEqual([action([id])])
    await updatePromotion(s.ctx, { publicId, version: 0, patch: { actions: detail?.actions } })
    expect(stored()).toEqual([action([id])])
  })

  it("update is version-conditional; a stale version is CONFLICT", async () => {
    const s = await promoHarness(getDb())
    const created = await createPromotion(s.ctx, { name: "First", actions: [ACTION] })
    const updated = await updatePromotion(s.ctx, {
      publicId: created.publicId,
      version: 0,
      patch: { name: "Second", enabled: false },
    })
    expect(updated.version).toBe(1)
    expect(await getPromotion(s.ctx, created.publicId)).toMatchObject({
      name: "Second",
      enabled: false,
      version: 1,
    })
    await expect(
      updatePromotion(s.ctx, { publicId: created.publicId, version: 0, patch: { name: "Stale" } }),
    ).rejects.toMatchObject({ code: "CONFLICT" })
  })

  it("update rejects a single date that breaks the stored window, writing nothing", async () => {
    const s = await promoHarness(getDb())
    const created = await createPromotion(s.ctx, {
      name: "Window",
      actions: [ACTION],
      startsAt: 1000,
      endsAt: 2000,
    })
    const audits = count(getDb(), "audit_log", "action = 'promotions:write'")
    const { publicId } = created
    await expect(
      updatePromotion(s.ctx, { publicId, version: 0, patch: { startsAt: 2000 } }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" })
    await expect(
      updatePromotion(s.ctx, { publicId, version: 0, patch: { endsAt: 500 } }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" })
    await expect(
      updatePromotion(s.ctx, { publicId, version: 3, patch: { endsAt: 500 } }),
    ).rejects.toMatchObject({ code: "CONFLICT" })
    expect(count(getDb(), "audit_log", "action = 'promotions:write'")).toBe(audits)
    expect(await getPromotion(s.ctx, publicId)).toMatchObject({
      startsAt: 1000,
      endsAt: 2000,
      version: 0,
    })
    const ok = await updatePromotion(s.ctx, { publicId, version: 0, patch: { endsAt: 3000 } })
    expect(ok.version).toBe(1)
  })

  it("setChannels replaces the set, accepts an empty set, and rejects unknown channels", async () => {
    const s = await promoHarness(getDb())
    const created = await createPromotion(s.ctx, { name: "Channels" })
    await setPromotionChannels(s.ctx, {
      publicId: created.publicId,
      channelIds: [s.channelB.publicId],
    })
    expect((await getPromotion(s.ctx, created.publicId))?.channelIds).toEqual([s.channelB.publicId])
    await setPromotionChannels(s.ctx, { publicId: created.publicId, channelIds: [] })
    expect((await getPromotion(s.ctx, created.publicId))?.channelIds).toEqual([])
    await expect(
      setPromotionChannels(s.ctx, {
        publicId: created.publicId,
        channelIds: ["chn_missing"],
      }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" })
  })

  it("lists the request channel and unassigned, but not other channels'", async () => {
    const s = await promoHarness(getDb())
    const onA = await createPromotion(s.ctx, { name: "On A" })
    const onB = await createPromotion(s.ctx, { name: "On B" })
    await setPromotionChannels(s.ctx, {
      publicId: onB.publicId,
      channelIds: [s.channelB.publicId],
    })
    const unassigned = await createPromotion(s.ctx, { name: "Nowhere" })
    await setPromotionChannels(s.ctx, { publicId: unassigned.publicId, channelIds: [] })

    const listedA = await listPromotions(s.ctx, { limit: 10 })
    expect(listedA.items.map((item) => item.publicId).sort()).toEqual(
      [onA.publicId, unassigned.publicId].sort(),
    )
    const listedB = await listPromotions({ platform: s.p, channel: s.channelB }, { limit: 10 })
    expect(listedB.items.map((item) => item.publicId).sort()).toEqual(
      [onB.publicId, unassigned.publicId].sort(),
    )
  })

  it("list filters by text in the name or coupon code, LIKE wildcards literal", async () => {
    const s = await promoHarness(getDb())
    const summer = await createPromotion(s.ctx, { name: "Summer 50%" })
    const coupon = await createPromotion(s.ctx, { name: "Welcome", couponCode: "HELLO10" })
    await createPromotion(s.ctx, { name: "Winter" })
    const ids = async (q: string) =>
      (await listPromotions(s.ctx, { q })).items.map((item) => item.publicId)
    expect(await ids("summer")).toEqual([summer.publicId])
    expect(await ids("hello")).toEqual([coupon.publicId])
    expect(await ids("%")).toEqual([summer.publicId])
    expect(await ids("_")).toEqual([])
    expect(await ids(" ")).toHaveLength(3)
  })

  it("list reports an invalid cursor as INVALID_INPUT", async () => {
    const s = await promoHarness(getDb())
    await expect(listPromotions(s.ctx, { cursor: "bad" })).rejects.toMatchObject({
      code: "INVALID_INPUT",
    })
  })
})
