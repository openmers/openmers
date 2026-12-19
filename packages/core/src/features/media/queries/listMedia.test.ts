import { describeOnTargets } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { listMedia } from "./listMedia"

const NOW = 1_700_000_000_000

function seedMedia(
  db: Database.Database,
  publicId: string,
  mime: string | null,
  channelId: number,
) {
  db.prepare(
    `INSERT INTO media (public_id, status, bucket, key, mime, created_at, updated_at)
     VALUES (?, 'ready', 'public', ?, ?, ?, ?)`,
  ).run(publicId, `public/media/${publicId}`, mime, NOW, NOW)
  const id = Number(db.prepare("SELECT id FROM media WHERE public_id = ?").pluck().get(publicId))
  db.prepare("INSERT INTO media_channels (media_id, channel_id, created_at) VALUES (?, ?, ?)").run(
    id,
    channelId,
    NOW,
  )
}

describeOnTargets("listMedia", (getDb) => {
  it("ignores malformed sizes JSON instead of failing the list", async () => {
    const db = getDb()
    const p = sqlitePlatform(db)
    db.prepare(
      `INSERT INTO channels
         (public_id, code, is_default, default_currency, currencies, default_lang, langs, created_at, updated_at)
       VALUES ('chn_b', 'b', 0, 'USD', '["USD"]', 'en', '["en"]', ?, ?)`,
    ).run(NOW, NOW)
    const b = Number(db.prepare("SELECT id FROM channels WHERE code = 'b'").pluck().get())
    seedMedia(db, "med_bad", "image/png", b)
    db.prepare("UPDATE media SET sizes = 'not-json' WHERE public_id = 'med_bad'").run()

    const listed = await listMedia({ platform: p, channel: { id: b } }, {})
    expect(listed.items.map((i) => i.id)).toEqual(["med_bad"])
    expect(listed.items[0]?.image?.srcset).toBeNull()
  })

  it("filters other as files that are neither image nor PDF", async () => {
    const db = getDb()
    const p = sqlitePlatform(db)
    db.prepare(
      `INSERT INTO channels
         (public_id, code, is_default, default_currency, currencies, default_lang, langs, created_at, updated_at)
       VALUES ('chn_a', 'a', 0, 'USD', '["USD"]', 'en', '["en"]', ?, ?)`,
    ).run(NOW, NOW)
    const a = Number(db.prepare("SELECT id FROM channels WHERE code = 'a'").pluck().get())
    seedMedia(db, "med_img", "image/png", a)
    seedMedia(db, "med_pdf", "application/pdf", a)
    seedMedia(db, "med_zip", "application/zip", a)
    seedMedia(db, "med_none", null, a)
    seedMedia(db, "med_other_img", "image/webp", a)

    const ctx = { platform: p, channel: { id: a } }
    const byOther = await listMedia(ctx, { mime: "other" })
    expect(byOther.items.map((i) => i.id).sort()).toEqual(["med_none", "med_zip"])

    const images = await listMedia(ctx, { mime: "image/" })
    expect(images.items.map((i) => i.id).sort()).toEqual(["med_img", "med_other_img"])
  })
})
