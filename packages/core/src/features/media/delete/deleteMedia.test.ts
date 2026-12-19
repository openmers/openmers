import { describeOnTargets } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { describe, expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { updateStoreBrand } from "../../settings/storeBrand"
import { MediaError } from "../types"
import { deleteMedia, objectKeys } from "./deleteMedia"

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

function seedMedia(db: Database.Database, publicId: string, channelId: number) {
  db.prepare(
    `INSERT INTO media (public_id, status, bucket, key, mime, created_at, updated_at)
     VALUES (?, 'ready', 'public', ?, 'image/png', ?, ?)`,
  ).run(publicId, `public/media/${publicId}.png`, NOW, NOW)
  const id = Number(db.prepare("SELECT id FROM media WHERE public_id = ?").pluck().get(publicId))
  db.prepare("INSERT INTO media_channels (media_id, channel_id, created_at) VALUES (?, ?, ?)").run(
    id,
    channelId,
    NOW,
  )
}

describe("objectKeys", () => {
  it("keeps the original key and ignores sizes that are not valid JSON", () => {
    expect(objectKeys("public/a.png", "[100,200]")).toEqual([
      "public/a.png",
      "public/a_100.webp",
      "public/a_200.webp",
    ])
    expect(objectKeys("public/a.png", "not-json")).toEqual(["public/a.png"])
    expect(objectKeys("public/a.png", null)).toEqual(["public/a.png"])
  })
})

describeOnTargets("media delete usage", (getDb) => {
  it("refuses deleting a media item used as the channel logo, then allows it after clearing", async () => {
    const db = getDb()
    const p = sqlitePlatform(db)
    const a = channel(db, "a")
    seedMedia(db, "med_logo", a)
    const ctx = { platform: p, now: NOW, channel: { id: a } }

    await updateStoreBrand(p, a, { logoMediaId: "med_logo" }, NOW, ACTOR)
    await expect(deleteMedia(ctx, { id: "med_logo" })).rejects.toBeInstanceOf(MediaError)
    expect(
      db.prepare("SELECT count(*) FROM media WHERE public_id = 'med_logo'").pluck().get(),
    ).toBe(1)

    await updateStoreBrand(p, a, { logoMediaId: null }, NOW, ACTOR)
    await deleteMedia(ctx, { id: "med_logo" })
    expect(
      db.prepare("SELECT count(*) FROM media WHERE public_id = 'med_logo'").pluck().get(),
    ).toBe(0)
  })
})
