import {
  createManualGroup,
  createPriceList,
  deletePriceList,
  duplicatePriceList,
  listPriceLists,
  reindexProduct,
  setPrices,
  updatePriceList,
} from "@openmers/core"
import { expect, it } from "vitest"
import { harness, signInCookie } from "./catalogHarness"

const NOW = 1_700_000_000_000

it("gives a contract list to the signed-in members of its customer groups only", async () => {
  const h = await harness()
  const ctx = {
    platform: h.platform,
    channel: h.channel,
    actor: { type: "admin" as const, id: 1, permissions: new Set<string>() },
    now: NOW,
    requestId: "req_group",
    lang: "en",
  }
  const db = h.sqlite.write
  const variant = db
    .prepare("SELECT public_id FROM product_variants LIMIT 1")
    .pluck()
    .get() as string
  const list = async (
    name: string,
    type: "base" | "contract",
    amount: number,
    groups?: string[],
  ) => {
    const created = await createPriceList(ctx, {
      name,
      currency: "USD",
      type,
      includesTax: false,
      customerGroupIds: groups,
    })
    await setPrices(ctx, {
      priceListPublicId: created.publicId,
      items: [{ variantPublicId: variant, amount }],
    })
    return created.publicId
  }
  await list("Base", "base", 1000)
  await reindexProduct(h.platform, h.product)
  const group = (name: string, affectsCommerce: boolean) =>
    createManualGroup(ctx, { name, affectsCommerce })
  const vip = await group("VIP", true)
  const news = await group("Newsletter", false)

  const member = await signInCookie(h, "vip@example.com")
  const plain = await signInCookie(h, "plain@example.com")
  db.prepare(
    `INSERT INTO customer_group_members (group_id, customer_id, source, added_at)
     SELECT g.id, c.id, 'manual', ? FROM customer_groups g, customers c
     WHERE g.public_id = ? AND c.email = 'vip@example.com'`,
  ).run(NOW, vip.publicId)
  db.prepare("UPDATE users SET session_version = session_version + 1").run()

  const prices = async (cookie?: string) => {
    const headers: Record<string, string> = cookie ? { cookie } : {}
    // biome-ignore lint/suspicious/noExplicitAny: JSON body in a test
    const body = async (path: string) => (await (await h.get(path, headers)).json()) as any
    return [
      (await body("product?slug=desk-lamp")).product.price.min,
      (await body("list?limit=2")).items[0].priceMin,
    ]
  }

  const contractList = await list("VIP prices", "contract", 700, [vip.publicId])
  expect(await prices(member)).toEqual([700, 700])
  expect(await prices(plain)).toEqual([1000, 1000])
  expect(await prices()).toEqual([1000, 1000])
  expect((await listPriceLists(ctx)).find((l) => l.publicId === contractList)).toMatchObject({
    customerGroups: [{ id: vip.publicId, name: "VIP" }],
  })

  const update = (customerGroupIds: string[], publicId = contractList) =>
    updatePriceList(ctx, { publicId, patch: { customerGroupIds } })
  await expect(update([news.publicId])).rejects.toThrow("Newsletter")
  await expect(update(["grp_none"])).rejects.toMatchObject({ code: "INVALID_INPUT" })
  const base = (await listPriceLists(ctx)).find((l) => l.type === "base")?.publicId
  await expect(update([vip.publicId], base)).rejects.toThrow("contract")
  expect(await prices(member)).toEqual([700, 700])

  // taking the group away counts from the next request, without a new sign-in
  await update([])
  expect(await prices(member)).toEqual([1000, 1000])
  await update([vip.publicId])
  expect(await prices(member)).toEqual([700, 700])

  const copy = await duplicatePriceList(ctx, { publicId: contractList })
  expect((await listPriceLists(ctx)).find((l) => l.publicId === copy.publicId)).toMatchObject({
    customerGroups: [{ id: vip.publicId, name: "VIP" }],
  })
  await deletePriceList(ctx, copy)
  expect(db.prepare("SELECT count(*) FROM price_list_targets").pluck().get()).toBe(1)
})

it("shows every shopper a running sale with the usual price beside it", async () => {
  const h = await harness()
  const ctx = {
    platform: h.platform,
    channel: h.channel,
    actor: { type: "admin" as const, id: 1, permissions: new Set<string>() },
    now: NOW,
    requestId: "req_sale",
    lang: "en",
  }
  const variantPublicId = h.sqlite.write
    .prepare("SELECT public_id FROM product_variants LIMIT 1")
    .pluck()
    .get() as string
  const list = async (type: "base" | "sale", amount: number) => {
    const { publicId } = await createPriceList(ctx, {
      name: type,
      currency: "USD",
      type,
      includesTax: false,
    })
    await setPrices(ctx, { priceListPublicId: publicId, items: [{ variantPublicId, amount }] })
  }
  await list("base", 1000)
  await list("sale", 750)
  await reindexProduct(h.platform, h.product)
  const { product } = await (await h.get("product?slug=desk-lamp")).json()
  expect(product.price).toMatchObject({ min: 750, was: 1000 })
  expect(product.variants[0].prices).toMatchObject([{ amount: 750, was: 1000 }])
  const page = await (await h.get("list?limit=2")).json()
  expect(page.items[0]).toMatchObject({ priceMin: 750, priceWas: 1000 })
  const feed = await (await h.get("feed")).json()
  expect(feed.items[0]).toMatchObject({ price: 750, was: 1000 })
})
