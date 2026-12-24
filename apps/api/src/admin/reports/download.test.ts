import { createAdminUser } from "@openmers/test-utils"
import { describe, expect, it } from "vitest"
import { cookieOf, HOST, harness, NOW, pair, setupAndLogin } from "../products/__testing__/harness"
import { addVariant, mainChannel } from "./__testing__/seed"

/** Seed a variant whose product is linked to the main channel, since product exports are channel scoped. */
function addListedVariant(
  h: Awaited<ReturnType<typeof harness>>,
  publicId: string,
  productPublicId: string,
  sku: string,
): void {
  addVariant(h, publicId, productPublicId, sku)
  h.sqlite.write
    .prepare(
      `INSERT INTO product_channels (product_id, channel_id, created_at)
       SELECT id, ?, ? FROM products WHERE public_id = ?`,
    )
    .run(mainChannel(h), NOW, productPublicId)
}

function download(h: Awaited<ReturnType<typeof harness>>, cookie: string, query: string) {
  return h.app.request(`http://${HOST}/rpc/admin/reports/export/download?${query}`, {
    headers: { cookie },
  })
}

describe("admin reports CSV download", () => {
  it("returns the products CSV with attachment and no-store headers", async () => {
    const h = await harness()
    const cookie = await setupAndLogin(h)
    addListedVariant(h, "var_1", "prd_1", "SKU-1")
    const res = await download(h, cookie, "kind=products")
    expect(res.status).toBe(200)
    expect(res.headers.get("content-type")).toBe("text/csv; charset=utf-8")
    expect(res.headers.get("content-disposition")).toMatch(
      /^attachment; filename="products-\d{4}-\d{2}-\d{2}\.csv"$/,
    )
    expect(res.headers.get("cache-control")).toBe("no-store")
    const text = await res.text()
    expect(text.split("\n")[0]).toBe(
      "sku,name,taxCategoryCode,slug,lang,description,seoTitle,seoDescription,status,facetValues,vendor,productType,googleCategory,tags,price",
    )
    expect(text).toContain("SKU-1")
    const audit = h.sqlite.write
      .prepare("SELECT request_id FROM audit_log WHERE entity_type = 'report_export'")
      .get() as { request_id: string }
    expect(audit.request_id).toBeTruthy()
  })

  it("refuses without the kind's data permission", async () => {
    const h = await harness()
    await setupAndLogin(h)
    await createAdminUser(h.sqlite.write, {
      publicId: "adm_reporter",
      name: "Reporter",
      email: "reporter@example.com",
      password: "reporter-pass-123",
      role: { code: "report_reader", permissions: ["reports:read"], channelId: 1 },
      now: NOW,
    })
    const login = await h.call("auth/login", {
      email: "reporter@example.com",
      password: "reporter-pass-123",
    })
    const cookie = pair(cookieOf(login))
    const res = await download(h, cookie, "kind=products")
    expect(res.status).toBe(403)
  })

  it("answers 413 over the row cap so the admin can fall back to the queue", async () => {
    const h = await harness({ reportExportMaxRows: 1 })
    const cookie = await setupAndLogin(h)
    addListedVariant(h, "var_1", "prd_1", "SKU-1")
    addListedVariant(h, "var_2", "prd_2", "SKU-2")
    const res = await download(h, cookie, "kind=products")
    expect(res.status).toBe(413)
    const body = (await res.json()) as { code: string; message: string }
    expect(body.code).toBe("EXPORT_TOO_LARGE")
    expect(body.message).toContain("1 rows")
  })
})
