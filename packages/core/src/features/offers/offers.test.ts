import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../__testing__/sqlitePlatform"
import { createDefaultChannel, loadChannels } from "../channels"
import { listPromotions } from "../promotions"
import { listShopTexts } from "../settings"
import {
  createOffer,
  deleteOffer,
  duplicateOffer,
  findShopOffer,
  getOffer,
  listOffers,
  listShopOffers,
  pauseOffer,
  publishOffer,
  recordOfferEvent,
  updateOffer,
} from "."
import type { OfferCtx } from "./types"

const NOW = Date.UTC(2026, 11, 31, 12)
const HOUR = 3_600_000

describeOnTargets("offers", (getDb) => {
  async function setup() {
    const platform = sqlitePlatform(getDb())
    await createDefaultChannel(platform, { publicId: "chn_1", code: "main", domain: "a.test" }, NOW)
    const channel = (await loadChannels(platform))[0]
    if (!channel) throw new Error("no channel")
    const actor = { type: "admin", id: 1, permissions: new Set() }
    const at = (now: number) =>
      ({ platform, channel, actor, now, requestId: "req", lang: "en" }) as unknown as OfferCtx
    const ctx = at(NOW)
    const live = async (now = NOW) => (await listShopOffers(ctx, now)).map(({ id }) => id)
    return { platform, channel, at, ctx, live }
  }

  it("shows a banner only between publishing and pausing, and only in its time", async () => {
    const { ctx, at, live } = await setup()
    const made = await createOffer(ctx, {
      kind: "banner",
      name: "New year",
      endsAt: NOW + 5 * HOUR,
      config: { text: "20% off", code: "NEW20" },
    })
    const { publicId } = made
    expect(made).toMatchObject({ status: "draft", config: { place: "top", ticker: false } })
    expect(await live()).toEqual([])
    expect((await findShopOffer(ctx, publicId))?.config).toMatchObject({
      text: "20% off",
    })

    expect((await publishOffer(ctx, publicId)).status).toBe("live")
    expect(await live()).toEqual([publicId])
    await updateOffer(ctx, { publicId, startsAt: NOW + HOUR })
    expect((await getOffer(ctx, publicId)).status).toBe("scheduled")
    expect(await live()).toEqual([])
    // an answer the shop keeps for some minutes has to know about it already
    expect(await live(NOW + HOUR - 60_000)).toEqual([publicId])
    expect(await live(NOW + 5 * HOUR)).toEqual([])
    expect((await getOffer(at(NOW + 5 * HOUR), publicId)).status).toBe("ended")

    expect((await pauseOffer(ctx, publicId)).status).toBe("paused")
    expect(await live(NOW + HOUR)).toEqual([])
    await expect(publishOffer(at(NOW + 6 * HOUR), publicId)).rejects.toMatchObject({
      code: "INVALID_STATE",
    })
  })

  it("changes only the settings that are sent, and names one that does not fit", async () => {
    const { ctx, platform, channel } = await setup()
    const { publicId } = await createOffer(ctx, {
      kind: "banner",
      name: "Shipping",
      config: { text: "Free shipping", buttonLabel: "Shop" },
      audience: { device: "mobile" },
    })
    const changed = await updateOffer(ctx, {
      publicId,
      config: { ticker: true },
      audience: { countries: ["TR"] },
    })
    expect(changed.config).toMatchObject({ text: "Free shipping", ticker: true })
    expect(changed.audience).toMatchObject({ device: "mobile", countries: ["TR"] })
    for (const [config, message] of [
      [{ txt: "x" }, /txt: banner has no such setting/],
      [{ background: "red" }, /^background: /],
      [{ buttonHref: "javascript:alert(1)" }, /^buttonHref: /],
      [{ buttonHref: "//evil.test" }, /^buttonHref: /],
    ] as const) {
      await expect(updateOffer(ctx, { publicId, config })).rejects.toThrow(message)
    }
    const texts = await listShopTexts(platform.db, channel.id)
    expect(texts.filter(({ kind }) => kind === "offer").map(({ text }) => text)).toEqual([
      "Free shipping",
      "Shop",
    ])
  })

  it("counts what visitors do with a live one, and forgets it when it is deleted", async () => {
    const { ctx, platform, channel } = await setup()
    const { publicId } = await createOffer(ctx, { kind: "banner", name: "A" })
    const count = (event: "view" | "click") =>
      recordOfferEvent(platform, { channelId: channel.id, publicId, event }, NOW)
    await count("view")
    await publishOffer(ctx, publicId)
    await count("view")
    await count("view")
    await count("click")
    expect((await getOffer(ctx, publicId)).stats).toEqual({
      views: 2,
      clicks: 1,
      closes: 0,
      signups: 0,
    })

    const copy = await duplicateOffer(ctx, publicId)
    expect(copy).toMatchObject({ name: "A (2)", status: "draft", stats: { views: 0 } })
    await deleteOffer(ctx, publicId)
    expect((await listOffers(ctx, "banner")).map((offer) => offer.publicId)).toEqual([
      copy.publicId,
    ])
    expect(getDb().prepare("SELECT count(*) FROM offer_stats").pluck().get()).toBe(0)
  })

  it("gives the rewards of a cart through promotions while it is live", async () => {
    const { ctx } = await setup()
    const rules = async () =>
      (await listPromotions(ctx, {})).items
        .map(({ name, enabled, endsAt, actionCodes }) => [name, enabled, endsAt, actionCodes])
        .sort()
    const tiers = [
      { at: 50_000, reward: "shipping", label: "Free shipping" },
      { at: 90_000, reward: "percent", bp: 1000, label: "10% off" },
    ]
    const { publicId } = await createOffer(ctx, { kind: "cart", name: "Cart", config: { tiers } })
    expect(await rules()).toEqual([])
    await publishOffer(ctx, publicId)
    expect(await rules()).toEqual([
      ["10% off", true, null, ["linePercent"]],
      ["Free shipping", true, null, ["shippingPercent"]],
    ])
    await updateOffer(ctx, { publicId, endsAt: NOW + HOUR, config: { tiers: tiers.slice(0, 1) } })
    expect(await rules()).toEqual([["Free shipping", true, NOW + HOUR, ["shippingPercent"]]])
    await pauseOffer(ctx, publicId)
    expect(await rules()).toEqual([])
    await publishOffer(ctx, publicId)
    await deleteOffer(ctx, publicId)
    expect(await rules()).toEqual([])
  })

  it("prices bundles through promotions, each kind its own way", async () => {
    const { ctx } = await setup()
    const rules = async (config: Record<string, unknown>) => {
      const { publicId } = await createOffer(ctx, { kind: "bundle", name: "Bundle", config })
      await publishOffer(ctx, publicId)
      const { items } = await listPromotions(ctx, {})
      await deleteOffer(ctx, publicId)
      return items.map(({ name, actionCodes }) => [name, ...actionCodes]).sort()
    }
    const off = { discount: "percent", bp: 1000 }
    const tiers = [{ quantity: 1 }, { quantity: 2, ...off }, { quantity: 3, shipping: true }]
    expect(await rules({ heading: "Buy more", tiers })).toEqual([
      ["Buy more", "shippingPercent"],
      ["Buy more", "tieredPrice"],
    ])
    // neither has products yet, so nothing is given
    expect(await rules({ mode: "set", tiers: [off] })).toEqual([])
    expect(await rules({ mode: "mix", tiers })).toEqual([])
  })
})
