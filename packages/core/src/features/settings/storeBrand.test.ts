import { describeOnTargets } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../__testing__/sqlitePlatform"
import { SettingError } from "./registry"
import { loadStoreBrand, updateStoreBrand } from "./storeBrand"

const NOW = 1_700_000_000_000
const ACTOR = { type: "admin" as const, id: 1 }

function channel(db: Database.Database, code: string): number {
  db.prepare(
    `INSERT INTO channels
       (public_id, code, is_default, default_currency, currencies, default_lang, langs, created_at, updated_at)
     VALUES (?, ?, 0, 'USD', '["USD"]', 'en', '["en"]', ?, ?)`,
  ).run(`chn_${code}`, code, NOW, NOW)
  return Number(db.prepare("SELECT id FROM channels WHERE code = ?").pluck().get(code))
}

function seedMedia(db: Database.Database, publicId: string, mime: string, channelId: number) {
  db.prepare(
    `INSERT INTO media (public_id, status, bucket, key, mime, created_at, updated_at)
     VALUES (?, 'ready', 'public', ?, ?, ?, ?)`,
  ).run(publicId, `public/media/${publicId}.png`, mime, NOW, NOW)
  const id = Number(db.prepare("SELECT id FROM media WHERE public_id = ?").pluck().get(publicId))
  db.prepare("INSERT INTO media_channels (media_id, channel_id, created_at) VALUES (?, ?, ?)").run(
    id,
    channelId,
    NOW,
  )
}

describeOnTargets("store brand settings", (getDb) => {
  it("is empty by default, stores per channel and resolves the logo URL", async () => {
    const db = getDb()
    const p = sqlitePlatform(db)
    const a = channel(db, "a")
    const b = channel(db, "b")
    seedMedia(db, "med_logo", "image/png", a)

    expect(await loadStoreBrand(p, a)).toEqual({
      address: "",
      description: {},
      contactEmail: "",
      legalName: "",
      phone: "",
      taxId: "",
      logoMediaId: null,
      logoUrl: null,
    })

    const saved = await updateStoreBrand(
      p,
      a,
      {
        description: { en: " Fresh coffee ", tr: "  " },
        address: "  1 Main St\nLondon  ",
        contactEmail: "help@shop.test",
        phone: " +90 212 000 00 00 ",
        logoMediaId: "med_logo",
      },
      NOW,
      ACTOR,
    )
    expect(saved.address).toBe("1 Main St\nLondon")
    expect(saved.logoMediaId).toBe("med_logo")
    expect(saved.logoUrl).toBe(p.storage.url("public/media/med_logo.png"))
    expect((await loadStoreBrand(p, b)).address).toBe("")

    const cleared = await updateStoreBrand(p, a, { logoMediaId: null }, NOW, ACTOR)
    expect(cleared).toEqual({
      address: "1 Main St\nLondon",
      description: { en: "Fresh coffee" },
      contactEmail: "help@shop.test",
      legalName: "",
      phone: "+90 212 000 00 00",
      taxId: "",
      logoMediaId: null,
      logoUrl: null,
    })
  })

  it("rejects a logo that is not an image of this channel", async () => {
    const db = getDb()
    const p = sqlitePlatform(db)
    const a = channel(db, "a")
    const b = channel(db, "b")
    seedMedia(db, "med_pdf", "application/pdf", a)
    seedMedia(db, "med_other", "image/png", b)

    for (const id of ["med_pdf", "med_other", "med_missing"]) {
      await expect(updateStoreBrand(p, a, { logoMediaId: id }, NOW, ACTOR)).rejects.toBeInstanceOf(
        SettingError,
      )
    }
    expect((await loadStoreBrand(p, a)).logoMediaId).toBeNull()
  })
})
