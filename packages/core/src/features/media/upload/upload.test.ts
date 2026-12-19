import { describeOnTargets, jpeg, png } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { MediaError, type UploadPolicy } from "../types"
import { confirmUpload } from "./confirmUpload"
import { createUpload } from "./createUpload"

const NOW = 1_700_000_000_000
const POLICY: UploadPolicy = { mimes: ["image/png", "image/jpeg"], maxBytes: 1000, maxPixels: 100 }

describeOnTargets("media upload", (getDb) => {
  function setup() {
    const db = getDb()
    const p = sqlitePlatform(db)
    const ctx = { platform: p, now: NOW }
    const keyOf = (id: string) =>
      String(db.prepare("SELECT key FROM media WHERE public_id = ?").pluck().get(id))
    const statusOf = (id: string) =>
      db.prepare("SELECT status FROM media WHERE public_id = ?").pluck().get(id)
    /** Creates a pending upload, puts `body` at its key and confirms it. */
    async function upload(mime: string, body: Uint8Array) {
      const created = await createUpload(ctx, {
        mime,
        bytes: body.length,
        policy: POLICY,
        bucket: "private",
        prefix: "media",
      })
      await p.storage.put(keyOf(created.id), body, { contentType: mime })
      return {
        id: created.id,
        result: await confirmUpload(ctx, { id: created.id, policy: POLICY }),
      }
    }
    return { p, ctx, keyOf, statusOf, upload }
  }

  it("rejects a disallowed type, a bad size and an unsafe prefix before writing a row", async () => {
    const { ctx, p } = setup()
    const base = { mime: "image/png", bytes: 10, policy: POLICY, bucket: "public" as const }
    for (const bad of [
      { ...base, prefix: "media", mime: "image/gif" },
      { ...base, prefix: "media", bytes: 0 },
      { ...base, prefix: "media", bytes: 1001 },
      { ...base, prefix: "media", bytes: 1.5 },
      { ...base, prefix: "../media" },
      { ...base, prefix: "media/" },
      { ...base, prefix: "/media" },
      { ...base, prefix: "a b" },
    ]) {
      await expect(createUpload(ctx, bad)).rejects.toBeInstanceOf(MediaError)
    }
    expect(p.storage.keys()).toEqual([])
  })

  it("creates a pending row under the prefix and signs a PUT with the type", async () => {
    const { ctx, keyOf, statusOf } = setup()
    const r = await createUpload(ctx, {
      mime: "image/jpeg",
      bytes: 10,
      policy: POLICY,
      bucket: "public",
      prefix: "personalization/cart_1",
    })
    expect(r.headers).toEqual({ "content-type": "image/jpeg" })
    expect(r.expiresAt).toBeGreaterThan(NOW)
    expect(keyOf(r.id)).toMatch(/^public\/personalization\/cart_1\/[0-9a-f]{32}\.jpg$/)
    expect(statusOf(r.id)).toBe("pending")
  })

  it("confirms a matching image with its real size and pixel dimensions", async () => {
    const { upload, statusOf } = setup()
    const body = png(40, 30)
    const { id, result } = await upload("image/png", body)
    expect(result).toMatchObject({ status: "ready", bytes: body.length, width: 40, height: 30 })
    expect(statusOf(id)).toBe("ready")
  })

  it("rejects and deletes an object whose sniffed type differs from the declared one", async () => {
    const { upload, statusOf, keyOf, p } = setup()
    const { id, result } = await upload("image/png", jpeg(10, 10))
    expect(result).toMatchObject({ status: "rejected", reason: "type" })
    expect(statusOf(id)).toBe("rejected")
    expect(p.storage.keys()).not.toContain(keyOf(id))
  })

  it("rejects an image over the pixel limit and an object over the byte limit", async () => {
    const { upload, p, ctx, keyOf } = setup()
    expect((await upload("image/png", png(101, 10))).result.reason).toBe("dimensions")
    const created = await createUpload(ctx, {
      mime: "image/png",
      bytes: 10,
      policy: POLICY,
      bucket: "private",
      prefix: "media",
    })
    // the client declared 10 bytes but uploaded more than the policy allows
    const big = new Uint8Array(1001)
    big.set(png(10, 10))
    await p.storage.put(keyOf(created.id), big)
    const r = await confirmUpload(ctx, { id: created.id, policy: POLICY })
    expect(r).toMatchObject({ status: "rejected", reason: "too_large" })
  })

  it("throws NOT_UPLOADED before the PUT and returns the stored outcome on a second confirm", async () => {
    const { ctx, upload } = setup()
    const created = await createUpload(ctx, {
      mime: "image/png",
      bytes: 10,
      policy: POLICY,
      bucket: "private",
      prefix: "media",
    })
    await expect(confirmUpload(ctx, { id: created.id, policy: POLICY })).rejects.toMatchObject({
      code: "NOT_UPLOADED",
    })
    const { id, result } = await upload("image/png", png(5, 5))
    expect(await confirmUpload(ctx, { id, policy: POLICY })).toEqual(result)
    await expect(confirmUpload(ctx, { id: "med_missing", policy: POLICY })).rejects.toMatchObject({
      code: "NOT_FOUND",
    })
  })
})
