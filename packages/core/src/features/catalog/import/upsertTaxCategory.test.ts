import { openTestDb } from "@openmers/test-utils"
import { afterEach, describe, expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { createDefaultChannel, loadChannels } from "../../channels"
import { getProduct } from "../products/queries/getProduct"
import type { CatalogCtx, CreateProductInput } from "../products/types"
import { previewUpsertMany } from "./previewUpsertMany"
import { upsertMany } from "./upsertMany"

const NOW = 1_700_000_000_000

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

async function prepare() {
  const conn = openTestDb()
  closers.push(() => conn.close())
  const platform = sqlitePlatform(conn)
  await createDefaultChannel(
    platform,
    { publicId: "chn_main", code: "main", domain: "shop.test" },
    NOW,
  )
  const insert = conn.prepare(
    "INSERT INTO tax_categories (code, name, created_at, updated_at) VALUES (?, ?, ?, ?)",
  )
  insert.run("standard", "S", NOW, NOW)
  insert.run("reduced", "R", NOW, NOW)
  const channel = (await loadChannels(platform))[0]
  if (!channel) throw new Error("no default channel")
  const ctx: CatalogCtx = {
    platform,
    channel,
    lang: "en",
    actor: { type: "admin", id: 1, permissions: new Set(["products:write"]) },
    now: NOW,
    requestId: "req_upsert_tax",
  }
  const rows = (table: string) =>
    conn.prepare(`SELECT count(*) FROM ${table}`).pluck().get() as number
  return { ctx, rows }
}

const entry = (taxCategoryCode: string): CreateProductInput => ({
  translations: [{ lang: "en", name: "Alpha", slug: "alpha" }],
  variants: [{ sku: "SKU-A", taxCategoryCode }],
})

const statuses = (results: { ok: boolean; status?: string; code?: string }[]) =>
  results.map((result) => (result.ok ? result.status : result.code))

async function taxOf(ctx: CatalogCtx, publicId: string) {
  return (await getProduct(ctx, publicId))?.variants[0]?.taxCategoryCode
}

describe("upsert: primary variant tax category", () => {
  it("a changed code is previewed and written as an update", async () => {
    const { ctx, rows } = await prepare()
    const [created] = await upsertMany(ctx, [entry("standard")])
    if (!created?.ok) throw new Error("create failed")
    const auditBefore = rows("audit_log")

    expect(statuses(await previewUpsertMany(ctx, [entry("reduced")]))).toEqual(["updated"])
    const results = await upsertMany(ctx, [entry("reduced")])
    expect(statuses(results)).toEqual(["updated"])
    expect(await taxOf(ctx, created.publicId)).toBe("reduced")
    expect(rows("audit_log")).toBeGreaterThan(auditBefore)

    // The next identical run sees the new code as stored.
    expect(statuses(await upsertMany(ctx, [entry("reduced")]))).toEqual(["unchanged"])
  })

  it("the same code stays unchanged and writes nothing", async () => {
    const { ctx, rows } = await prepare()
    await upsertMany(ctx, [entry("standard")])
    const auditBefore = rows("audit_log")
    expect(statuses(await previewUpsertMany(ctx, [entry("standard")]))).toEqual(["unchanged"])
    expect(statuses(await upsertMany(ctx, [entry("standard")]))).toEqual(["unchanged"])
    expect(rows("audit_log")).toBe(auditBefore)
  })

  it("a blank code keeps the stored category", async () => {
    const { ctx } = await prepare()
    const [created] = await upsertMany(ctx, [entry("standard")])
    if (!created?.ok) throw new Error("create failed")
    expect(statuses(await upsertMany(ctx, [entry("")]))).toEqual(["unchanged"])
    expect(await taxOf(ctx, created.publicId)).toBe("standard")
  })

  it("an unknown code is refused in the preview and by the write", async () => {
    const { ctx, rows } = await prepare()
    const [created] = await upsertMany(ctx, [entry("standard")])
    if (!created?.ok) throw new Error("create failed")
    const auditBefore = rows("audit_log")

    expect(statuses(await previewUpsertMany(ctx, [entry("ghost")]))).toEqual(["INVALID_INPUT"])
    expect(statuses(await upsertMany(ctx, [entry("ghost")]))).toEqual(["INVALID_INPUT"])
    expect(await taxOf(ctx, created.publicId)).toBe("standard")
    expect(rows("audit_log")).toBe(auditBefore)
  })
})
