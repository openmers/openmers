import { describe, expect, it } from "vitest"
import { s3Storage } from "./s3"

const creds = {
  accessKeyId: "AKIAIOSFODNN7EXAMPLE",
  secretAccessKey: "secret",
  region: "us-east-1",
  endpoint: "https://s3.example.test",
  bucket: "bucket",
  publicBaseUrl: "https://media.example.test",
}

const withLength = (length: string | null) =>
  s3Storage({
    ...creds,
    fetch: async () =>
      new Response("abc", { headers: length === null ? {} : { "content-length": length } }),
  })

describe("s3Storage", () => {
  it("signs the upload content-type into a PUT link", async () => {
    const url = await s3Storage(creds).signedUrl("public/a.png", {
      method: "PUT",
      expiresIn: 900,
      now: 0,
      contentType: "image/png",
    })
    expect(new URL(url).searchParams.get("X-Amz-SignedHeaders")).toBe("content-type;host")
  })

  it("aborts a request that never answers after timeoutMs", async () => {
    let signal: AbortSignal | undefined
    const storage = s3Storage({
      ...creds,
      timeoutMs: 10,
      fetch: (_url, init) =>
        new Promise<Response>((_resolve, reject) => {
          signal = init?.signal ?? undefined
          signal?.addEventListener("abort", () => reject(signal?.reason))
        }),
    })
    await expect(storage.head("a.txt")).rejects.toThrow()
    expect(signal?.aborted).toBe(true)
  })

  it.each([
    ["3", 3],
    ["abc", 0],
    ["-5", 0],
    ["1.5", 0],
    ["1e300", 0],
    [null, 0],
  ])("reads content-length %s as size %d", async (length, size) => {
    expect((await withLength(length).head("a.txt"))?.size).toBe(size)
    expect((await withLength(length).get("a.txt"))?.size).toBe(size)
  })
})
