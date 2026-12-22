import { mkdtemp, readdir, readFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { Hono } from "hono"
import { afterEach, beforeEach, expect, it } from "vitest"
import { localStorage } from "../platform/node/localStorage"
import type { AppEnv } from "./env"
import { mountStorage } from "./storageRoute"

let dir: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "openmers-upload-"))
})
afterEach(() => rm(dir, { recursive: true, force: true }))

async function upload(body: ReadableStream<Uint8Array>, length: number) {
  const storage = localStorage({ dir, baseUrl: "http://shop.test", secret: "s".repeat(32) })
  const app = new Hono<AppEnv>()
  mountStorage(app, storage, () => 0)
  const url = await storage.signedUrl("private/a.zip", { method: "PUT", expiresIn: 60, now: 0 })
  return app.request(url, {
    method: "PUT",
    body,
    headers: { "content-length": String(length) },
    duplex: "half",
  } as RequestInit)
}

it("streams an upload to disk", async () => {
  const parts = Array.from({ length: 40 }, (_, i) => new Uint8Array(64 * 1024).fill(i))
  const res = await upload(
    new Response(new Blob(parts)).body as ReadableStream<Uint8Array>,
    40 * 64 * 1024,
  )
  expect(res.status).toBe(200)
  expect(Buffer.concat(parts).equals(await readFile(join(dir, "private/a.zip")))).toBe(true)
})

it("leaves nothing behind when the upload breaks off", async () => {
  const broken = new ReadableStream<Uint8Array>({
    start: (controller) => controller.enqueue(new Uint8Array(1024)),
    pull: (controller) => controller.error(new Error("connection lost")),
  })
  expect((await upload(broken, 4096)).status).toBe(500)
  expect(await readdir(join(dir, "private"))).toEqual([])
})

it("refuses a file over the cap before reading it", async () => {
  expect((await upload(new ReadableStream<Uint8Array>(), 101 * 1024 * 1024)).status).toBe(413)
})
