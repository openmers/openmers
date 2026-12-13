import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { collectionHarness, count, seedProduct } from "./__testing__/harness"
import { createCollection } from "./createCollection"
import { getCollection } from "./getCollection"
import { addCollectionProducts, setCollectionProducts } from "./membership"
import { reorderCollectionProducts } from "./reorderProducts"

describeOnTargets("collection product order", (getDb) => {
  it("keeps set/add order, moves one product and reindexes only moved ones", async () => {
    const s = await collectionHarness(getDb())
    const { publicId } = await createCollection(s.ctx, {
      translations: [{ lang: "en", name: "Featured" }],
    })
    for (const id of ["prod_a", "prod_b", "prod_c", "prod_d"]) seedProduct(s.db, id)
    seedProduct(s.db, "prod_other", "chn_second")
    const order = async () => (await getCollection(s.ctx, publicId))?.productPublicIds

    await setCollectionProducts(s.ctx, { publicId, productPublicIds: ["prod_c", "prod_a"] })
    expect(await order()).toEqual(["prod_c", "prod_a"])
    await addCollectionProducts(s.ctx, { publicId, productPublicIds: ["prod_d", "prod_b"] })
    expect(await order()).toEqual(["prod_c", "prod_a", "prod_d", "prod_b"])

    s.db.prepare("DELETE FROM outbox").run()
    const moved = await reorderCollectionProducts(s.ctx, {
      publicId,
      productPublicId: "prod_b",
      position: 1,
    })
    expect(moved.productPublicIds).toEqual(["prod_c", "prod_b", "prod_a", "prod_d"])
    expect(await order()).toEqual(["prod_c", "prod_b", "prod_a", "prod_d"])
    // prod_c kept position 0, so only the other three are reindexed.
    expect(count(s.db, "outbox", "event = 'product.changed'")).toBe(3)
    // Every variant of a product shares its position.
    expect(
      s.db
        .prepare(
          `SELECT count(DISTINCT cv.position) FROM collection_variants cv
           JOIN product_variants pv ON pv.id = cv.variant_id
           JOIN products p ON p.id = pv.product_id WHERE p.public_id = 'prod_b'`,
        )
        .pluck()
        .get(),
    ).toBe(1)

    // Past the end means last; an unchanged order writes nothing.
    await reorderCollectionProducts(s.ctx, { publicId, productPublicId: "prod_c", position: 99 })
    expect(await order()).toEqual(["prod_b", "prod_a", "prod_d", "prod_c"])
    s.db.prepare("DELETE FROM outbox").run()
    await reorderCollectionProducts(s.ctx, { publicId, productPublicId: "prod_c", position: 3 })
    expect(count(s.db, "outbox")).toBe(0)

    await expect(
      reorderCollectionProducts(s.ctx, { publicId, productPublicId: "prod_other", position: 0 }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" })
    await expect(
      reorderCollectionProducts(s.ctx, { publicId, productPublicId: "prod_x", position: 0 }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" })
    await expect(
      reorderCollectionProducts(s.ctx, { publicId, productPublicId: "prod_a", position: -1 }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" })
    await expect(
      reorderCollectionProducts(s.ctx, {
        publicId: "col_missing",
        productPublicId: "prod_a",
        position: 0,
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" })
  })

  it("orders pre-existing memberships (all position 0) by variant id, then renumbers", async () => {
    const s = await collectionHarness(getDb())
    const { publicId } = await createCollection(s.ctx, {
      translations: [{ lang: "en", name: "Legacy" }],
    })
    for (const id of ["prod_a", "prod_b", "prod_c"]) seedProduct(s.db, id)
    await setCollectionProducts(s.ctx, {
      publicId,
      productPublicIds: ["prod_c", "prod_b", "prod_a"],
    })
    // What the migration leaves behind: every row at the default position.
    s.db.prepare("UPDATE collection_variants SET position = 0").run()
    expect((await getCollection(s.ctx, publicId))?.productPublicIds).toEqual([
      "prod_a",
      "prod_b",
      "prod_c",
    ])
    const moved = await reorderCollectionProducts(s.ctx, {
      publicId,
      productPublicId: "prod_c",
      position: 0,
    })
    expect(moved.productPublicIds).toEqual(["prod_c", "prod_a", "prod_b"])
  })
})
