import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import type { CtxActor } from "../../../ctx"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { createDefaultChannel } from "../../channels"
import { downloadReportCsv, type ReportCsvDownloadCtx } from "./downloadCsv"
import { HEADERS } from "./rows"

const NOW = Date.UTC(2026, 0, 1, 12)

const ADMIN: CtxActor = {
  type: "admin",
  id: 7,
  permissions: new Set(["reports:read", "products:read"]),
}

function run(db: import("better-sqlite3").Database, text: string, ...args: unknown[]): number {
  return Number(db.prepare(text).run(...args).lastInsertRowid)
}

function addProduct(db: import("better-sqlite3").Database, taxId: number, n: number): void {
  const productId = run(
    db,
    "INSERT INTO products (public_id, status, created_at, updated_at) VALUES (?, 'active', ?, ?)",
    `prd_${n}`,
    NOW,
    NOW,
  )
  run(
    db,
    `INSERT INTO product_translations (product_id, lang, name, slug, created_at, updated_at)
     VALUES (?, 'en', ?, ?, ?, ?)`,
    productId,
    `Product ${n}`,
    `product-${n}`,
    NOW,
    NOW,
  )
  run(
    db,
    `INSERT INTO product_variants (public_id, product_id, sku, tax_category_id, created_at,
       updated_at) VALUES (?, ?, ?, ?, ?, ?)`,
    `var_${n}`,
    productId,
    `SKU-${n}`,
    taxId,
    NOW,
    NOW,
  )
  run(
    db,
    "INSERT INTO product_channels (product_id, channel_id, created_at) VALUES (?, 1, ?)",
    productId,
    NOW,
  )
}

function ctxOf(platform: ReturnType<typeof sqlitePlatform>): ReportCsvDownloadCtx {
  return {
    platform,
    channelId: 1,
    now: NOW,
    actor: ADMIN,
    requestId: "req-download",
    permissions: ADMIN.permissions,
  }
}

describeOnTargets("download report csv", (getDb) => {
  it("returns the csv for a small export and audits it", async () => {
    const db = getDb()
    const platform = sqlitePlatform(db)
    await createDefaultChannel(
      platform,
      { publicId: "chn_main", code: "main", domain: "shop.test" },
      NOW,
    )
    const taxId = run(
      db,
      "INSERT INTO tax_categories (code, name, created_at, updated_at) VALUES ('standard', 'S', ?, ?)",
      NOW,
      NOW,
    )
    addProduct(db, taxId, 1)

    const result = await downloadReportCsv(ctxOf(platform), { kind: "products" }, 5)
    expect(result.status).toBe("ok")
    if (result.status !== "ok") throw new Error("expected ok")
    expect(result.rows).toBe(1)
    expect(result.filename).toMatch(/^products-\d{4}-\d{2}-\d{2}\.csv$/)
    const lines = result.csv.split("\n")
    expect(lines[0]).toBe(HEADERS.products.join(","))
    expect(lines[1]).toContain("SKU-1")
    expect(lines[1]).toContain("Product 1")
    const audit = db
      .prepare("SELECT request_id FROM audit_log WHERE entity_type = 'report_export'")
      .get() as { request_id: string }
    expect(audit.request_id).toBe("req-download")
  })

  it("reports too_large over the cap instead of truncating", async () => {
    const db = getDb()
    const platform = sqlitePlatform(db)
    await createDefaultChannel(
      platform,
      { publicId: "chn_main", code: "main", domain: "shop.test" },
      NOW,
    )
    const taxId = run(
      db,
      "INSERT INTO tax_categories (code, name, created_at, updated_at) VALUES ('standard', 'S', ?, ?)",
      NOW,
      NOW,
    )
    addProduct(db, taxId, 1)
    addProduct(db, taxId, 2)

    const result = await downloadReportCsv(ctxOf(platform), { kind: "products" }, 1)
    expect(result).toEqual({ status: "too_large" })
    expect(
      db.prepare("SELECT count(*) AS n FROM audit_log WHERE entity_type = 'report_export'").get(),
    ).toEqual({ n: 0 })
  })

  it("rejects a missing data permission", async () => {
    const platform = sqlitePlatform(getDb())
    const permissions = new Set(["reports:read"])
    await expect(
      downloadReportCsv({ ...ctxOf(platform), permissions }, { kind: "products" }),
    ).rejects.toMatchObject({ code: "EXPORT_FORBIDDEN", status: 403 })
  })
})
