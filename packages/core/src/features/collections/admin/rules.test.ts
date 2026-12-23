import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import type { OutboxJob } from "../../../jobs/types"
import { collectionHarness, count, NOW, seedProduct } from "./__testing__/harness"
import { createCollection } from "./createCollection"
import { getCollection } from "./getCollection"
import { addCollectionProducts } from "./membership"
import { reorderCollectionProducts } from "./reorderProducts"
import { collectionRulesHandler, syncRuleMemberships } from "./ruleMembership"
import { updateCollection } from "./updateCollection"

type Db = Parameters<typeof seedProduct>[0]

function facetValue(db: Db, facetCode: string, code: string): number {
  db.prepare("INSERT OR IGNORE INTO facets (code, created_at, updated_at) VALUES (?, ?, ?)").run(
    facetCode,
    NOW,
    NOW,
  )
  const facetId = db.prepare("SELECT id FROM facets WHERE code = ?").pluck().get(facetCode)
  return Number(
    db
      .prepare(
        "INSERT INTO facet_values (facet_id, code, created_at, updated_at) VALUES (?, ?, ?, ?)",
      )
      .run(facetId, code, NOW, NOW).lastInsertRowid,
  )
}

const job = (payload: Record<string, unknown>): OutboxJob => ({
  id: 1,
  publicId: "evt_1",
  kind: "collection",
  topic: "collection.rules",
  payload,
  appInstallationId: null,
  attempts: 0,
})

describeOnTargets("rule-based collections", (getDb) => {
  it("keeps facet rule membership in sync and refuses manual edits", async () => {
    const s = await collectionHarness(getDb())
    const red = facetValue(s.db, "color", "red")
    const blue = facetValue(s.db, "color", "blue")
    const a = seedProduct(s.db, "prod_a")
    const b = seedProduct(s.db, "prod_b")
    seedProduct(s.db, "prod_c")
    const link = s.db.prepare(
      "INSERT INTO product_facet_values (product_id, facet_value_id, created_at) VALUES (?, ?, ?)",
    )
    link.run(a.productId, red, NOW)
    s.db
      .prepare(
        "INSERT INTO variant_facet_values (variant_id, facet_value_id, created_at) VALUES (?, ?, ?)",
      )
      .run(b.variantIds[0], blue, NOW)
    const syncAll = async () => {
      for (const id of ["prod_a", "prod_b", "prod_c"]) await syncRuleMemberships(s.p, id)
    }

    const { publicId } = await createCollection(s.ctx, {
      translations: [{ lang: "en", name: "Red" }],
      rule: { match: "all", values: [{ facetCode: "color", code: "red" }] },
    })
    expect(count(s.db, "outbox", "event = 'collection.rules'")).toBe(1)
    await collectionRulesHandler(job({ collection: publicId, cursor: 0 }), {
      platform: s.p,
      now: NOW,
    })
    expect(
      s.db
        .prepare("SELECT payload FROM outbox WHERE event = 'product.changed' ORDER BY id")
        .pluck()
        .all(),
    ).toEqual([JSON.stringify({ product: "prod_a" })])
    await syncAll()
    let detail = await getCollection(s.ctx, publicId)
    expect(detail?.productPublicIds).toEqual(["prod_a"])
    expect(detail?.rule).toEqual({
      match: "all",
      values: [{ facetCode: "color", code: "red" }],
      conditions: [],
    })

    await expect(
      addCollectionProducts(s.ctx, { publicId, productPublicIds: ["prod_c"] }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" })
    await expect(
      reorderCollectionProducts(s.ctx, { publicId, productPublicId: "prod_a", position: 0 }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" })

    // "any" over both values: prod_b joins through one variant only.
    const updated = await updateCollection(s.ctx, {
      publicId,
      version: 0,
      patch: {},
      rule: {
        match: "any",
        values: [
          { facetCode: "color", code: "red" },
          { facetCode: "color", code: "blue" },
        ],
      },
    })
    await syncAll()
    detail = await getCollection(s.ctx, publicId)
    expect(detail?.productPublicIds.sort()).toEqual(["prod_a", "prod_b"])
    expect(count(s.db, "collection_variants", `variant_id = ${b.variantIds[0]}`)).toBe(1)
    expect(count(s.db, "collection_variants", `variant_id = ${b.variantIds[1]}`)).toBe(0)

    // A facet change followed by the product's reindex drops it.
    s.db.prepare("DELETE FROM product_facet_values WHERE product_id = ?").run(a.productId)
    await syncRuleMemberships(s.p, "prod_a")
    expect((await getCollection(s.ctx, publicId))?.productPublicIds).toEqual(["prod_b"])

    await expect(
      updateCollection(s.ctx, {
        publicId,
        version: updated.version,
        patch: {},
        rule: { match: "all", values: [{ facetCode: "color", code: "green" }] },
      }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" })

    // Turning manual keeps the members and allows manual edits again.
    await updateCollection(s.ctx, { publicId, version: updated.version, patch: {}, rule: null })
    await syncAll()
    detail = await getCollection(s.ctx, publicId)
    expect(detail?.rule).toBeNull()
    expect(detail?.productPublicIds).toEqual(["prod_b"])
    await addCollectionProducts(s.ctx, { publicId, productPublicIds: ["prod_c"] })
    expect((await getCollection(s.ctx, publicId))?.productPublicIds).toEqual(["prod_b", "prod_c"])
  })

  it("follows brand, tag and price conditions of any product", async () => {
    const s = await collectionHarness(getDb())
    const a = seedProduct(s.db, "prod_a")
    seedProduct(s.db, "prod_b")
    s.db.exec(`UPDATE products SET vendor = 'Acme', tags = '["sale"]';
      UPDATE channels SET is_default = (public_id = 'chn_main');`)
    const list = Number(
      s.db
        .prepare(`INSERT INTO price_lists (public_id, name, channel_id, currency, type, priority, includes_tax,
          created_at, updated_at) SELECT 'pl_1', 'base', id, 'USD', 'base', 0, 0, 0, 0 FROM channels
          WHERE public_id = 'chn_main'`)
        .run().lastInsertRowid,
    )
    s.db
      .prepare("UPDATE channels SET default_price_list_id = ? WHERE public_id = 'chn_main'")
      .run(list)
    s.db
      .prepare(`INSERT INTO prices (price_list_id, variant_id, amount, currency, created_at, updated_at)
        VALUES (?, ?, 900, 'USD', 0, 0)`)
      .run(list, a.variantIds[0])
    const conditions = [
      { field: "vendor" as const, op: "is" as const, value: "acme" },
      { field: "price" as const, op: "less_than" as const, value: "1000" },
    ]
    const { publicId } = await createCollection(s.ctx, {
      translations: [{ lang: "en", name: "Cheap" }],
      rule: { match: "all", values: [], conditions },
    })
    await collectionRulesHandler(job({ collection: publicId, cursor: 0 }), {
      platform: s.p,
      now: NOW,
    })
    // nothing tells which products fit, so every one is looked at
    expect(count(s.db, "outbox", "event = 'product.changed'")).toBe(2)
    for (const id of ["prod_a", "prod_b"]) await syncRuleMemberships(s.p, id)
    const detail = await getCollection(s.ctx, publicId)
    expect(detail?.rule).toEqual({ match: "all", values: [], conditions })
    expect(detail?.productPublicIds).toEqual(["prod_a"])
    expect(count(s.db, "collection_variants")).toBe(1)
  })
})
