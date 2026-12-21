import { openTestDb } from "@openmers/test-utils"
import { sqlitePlatform } from "../../../__testing__/sqlitePlatform"
import { createDefaultChannel, loadChannels } from "../../../channels"
import type { CatalogCtx, CreateProductInput } from "../../products/types"
import type { upsertMany } from "../upsertMany"

const NOW = 1_700_000_000_000

/** Test files run these in afterEach to close every connection `prepare` opened. */
export const closers: (() => void)[] = []

export function closeAll() {
  for (const close of closers.splice(0)) close()
}

export async function prepare() {
  const conn = openTestDb()
  closers.push(() => conn.close())
  const platform = sqlitePlatform(conn)
  await createDefaultChannel(
    platform,
    { publicId: "chn_main", code: "main", domain: "shop.test" },
    NOW,
  )
  conn
    .prepare(
      "INSERT INTO tax_categories (code, name, created_at, updated_at) VALUES ('standard', 'S', ?, ?)",
    )
    .run(NOW, NOW)
  const channel = (await loadChannels(platform))[0]
  if (!channel) throw new Error("no default channel")
  const ctx: CatalogCtx = {
    platform,
    channel,
    lang: "en",
    actor: { type: "admin", id: 1, permissions: new Set(["products:write"]) },
    now: NOW,
    requestId: "req_upsert",
  }
  const rows = (table: string) => conn.prepare(`SELECT count(*) FROM ${table}`).pluck().get()
  return { conn, ctx, rows }
}

export const entry = (
  name: string,
  slug: string,
  sku: string,
  extra: Partial<CreateProductInput> = {},
): CreateProductInput => ({
  translations: [{ lang: "en", name, slug }],
  variants: [{ sku, taxCategoryCode: "standard" }],
  ...extra,
})

export const statuses = (results: Awaited<ReturnType<typeof upsertMany>>) =>
  results.map((result) => (result.ok ? result.status : result.code))
