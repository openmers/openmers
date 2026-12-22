import { describe, expect, it } from "vitest"
import { enforceDraft, importsPrices, publishes } from "./draft"

describe("enforceDraft publishing guard", () => {
  it("refuses publish/activate calls without agent:publish", () => {
    expect(enforceDraft("products_update", { patch: { status: "active" } })).toEqual({
      error: "PUBLISH_FORBIDDEN",
    })
    expect(enforceDraft("promotions_update", { patch: { enabled: true } })).toEqual({
      error: "PUBLISH_FORBIDDEN",
    })
    expect(enforceDraft("payment_methods_update", { patch: { enabled: true } })).toEqual({
      error: "PUBLISH_FORBIDDEN",
    })
    expect(enforceDraft("pages_update", { patch: { status: "published" } })).toEqual({
      error: "PUBLISH_FORBIDDEN",
    })
    expect(enforceDraft("posts_create", { status: "published" })).toEqual({
      error: "PUBLISH_FORBIDDEN",
    })
    expect(enforceDraft("themes_publishBuild", {})).toEqual({ error: "PUBLISH_FORBIDDEN" })
    expect(enforceDraft("themes_publishSettings", {})).toEqual({ error: "PUBLISH_FORBIDDEN" })
    expect(enforceDraft("themes_rollback", {})).toEqual({ error: "PUBLISH_FORBIDDEN" })
  })

  it("treats a future publish date on posts as publishing", () => {
    const now = 1_700_000_000_000
    expect(publishes("posts_create", { status: "draft", publishedAt: now + 1 }, now)).toBe(true)
    expect(publishes("posts_update", { patch: { publishedAt: now + 1 } }, now)).toBe(true)
    expect(publishes("posts_update", { patch: { publishedAt: now - 1 } }, now)).toBe(false)
    expect(
      enforceDraft("posts_update", { patch: { publishedAt: Date.now() + 1_000_000 } }),
    ).toEqual({ error: "PUBLISH_FORBIDDEN" })
  })

  it("allows publish calls with agent:publish", () => {
    const input = { publicId: "p_1", version: 0, patch: { status: "active" } }
    expect(enforceDraft("products_update", input, true)).toEqual({ input })
    expect(enforceDraft("pages_update", { patch: { status: "published" } }, true)).toEqual({
      input: { patch: { status: "published" } },
    })
    expect(enforceDraft("themes_publishBuild", {}, true)).toEqual({ input: {} })
  })

  it("allows draft writes without agent:publish", () => {
    expect(enforceDraft("products_update", { patch: { name: "Draft" } })).toEqual({
      input: { patch: { name: "Draft" } },
    })
    expect(enforceDraft("themes_saveDraftSettings", { settings: {} })).toEqual({
      input: { settings: {} },
    })
    expect(enforceDraft("pages_update", { patch: { status: "draft" } })).toEqual({
      input: { patch: { status: "draft" } },
    })
  })
})

describe("enforceDraft products_upsertMany", () => {
  it("rejects an entry that publishes", () => {
    expect(enforceDraft("products_upsertMany", { items: [{ status: "active" }] })).toEqual({
      error: "PUBLISH_FORBIDDEN",
    })
  })

  it("leaves the entries untouched so a live product is not unpublished", () => {
    const input = { items: [{ sku: "a" }] }
    expect(enforceDraft("products_upsertMany", input)).toEqual({ input })
  })
})

describe("enforceDraft product creation", () => {
  it("forces products_create to draft even with agent:publish", () => {
    expect(enforceDraft("products_create", { name: "P", status: "active" }, true)).toEqual({
      input: { name: "P", status: "draft" },
    })
    expect(enforceDraft("products_create", { name: "P", status: "active" })).toEqual({
      input: { name: "P", status: "draft" },
    })
  })

  it("forces products_createMany to draft even with agent:publish", () => {
    expect(
      enforceDraft("products_createMany", { items: [{ sku: "a", status: "active" }] }, true),
    ).toEqual({ input: { items: [{ sku: "a", status: "draft" }] } })
    expect(
      enforceDraft("products_createMany", { items: [{ sku: "a", status: "active" }] }),
    ).toEqual({ input: { items: [{ sku: "a", status: "draft" }] } })
  })

  it("does not report product creation as publishing", () => {
    expect(publishes("products_create", { status: "active" })).toBe(false)
    expect(publishes("products_createMany", { items: [{ status: "active" }] })).toBe(false)
  })
})

describe("enforceDraft payment methods", () => {
  it("forces an agent-created payment method disabled", () => {
    const input = { code: "cod", name: "Cash", handlerCode: "cashOnDelivery" }
    expect(enforceDraft("payment_methods_create", input)).toEqual({
      input: { ...input, enabled: false },
    })
  })

  it("rejects an agent enabling a payment method", () => {
    expect(
      enforceDraft("payment_methods_update", { code: "cod", patch: { enabled: true } }),
    ).toEqual({ error: "PUBLISH_FORBIDDEN" })
  })

  it("leaves an update that does not enable it untouched", () => {
    const input = { code: "cod", patch: { name: "Cash" } }
    expect(enforceDraft("payment_methods_update", input)).toEqual({ input })
  })
})

describe("publishes product CSV", () => {
  it("detects an active row unless it is a dry run", () => {
    const csv = "sku,name,taxCategoryCode,status\nA,Alpha,standard,active"
    expect(publishes("products_importCsv", { csv })).toBe(true)
    expect(publishes("products_importCsv", { csv, dryRun: true })).toBe(false)
    expect(
      publishes("products_importCsv", {
        csv: "sku,name,taxCategoryCode,status\nA,Alpha,standard,draft",
      }),
    ).toBe(false)
  })
})

describe("importsPrices", () => {
  it("is true only for a real import whose file carries a price", () => {
    const input = (csv: string, extra = {}) => JSON.stringify({ csv, ...extra })
    const priced = "sku,name,taxCategoryCode,price\nA,Mug,standard,5"
    expect(importsPrices("products_importCsv", input(priced))).toBe(true)
    expect(importsPrices("products_importCsv", input(priced, { dryRun: true }))).toBe(false)
    expect(importsPrices("products_importCsv", input(priced.replace("5", "")))).toBe(false)
    expect(importsPrices("products_importCsv", "not json")).toBe(false)
  })
})
