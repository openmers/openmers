import { afterEach, describe, expect, it } from "vitest"
import { admin, commerceHarness, type Harness, HOST, NOW } from "../checkout/testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

const IP = "203.0.113.7"
const OTHER_IP = "198.51.100.20"

async function setup(h: Harness) {
  const adm = await admin(h)
  await adm.call("admin/blogComments/settings/update", { enabled: true, commentNotify: true })
  const created = await adm.call("admin/posts/create", {
    status: "published",
    publishedAt: NOW,
    translations: [{ lang: "en", title: "Hello" }],
  })
  expect(created.status).toBe(200)
  return created.json.publicId as string
}

const comment = (postId: string) => ({
  postId,
  authorName: "Ada",
  body: "Nice post",
})

describe("shop blog comments rate limit", () => {
  it("refuses the 11th comment from one IP and allows a different IP", async () => {
    const h = await commerceHarness(closers)
    const postId = await setup(h)
    const anon = h.client()
    for (let i = 0; i < 10; i++) {
      const res = await anon.call("shop/blogComments/create", comment(postId), {
        "x-forwarded-for": IP,
      })
      expect(res.status).toBe(200)
    }
    const blocked = await anon.call("shop/blogComments/create", comment(postId), {
      "x-forwarded-for": IP,
    })
    expect(blocked.status).toBe(429)
    expect(blocked.json).toMatchObject({ code: "RATE_LIMITED" })

    const other = await anon.call("shop/blogComments/create", comment(postId), {
      "x-forwarded-for": OTHER_IP,
    })
    expect(other.status).toBe(200)
  })

  it("keys a Node client on its public socket address, not on spoofed forwarding headers", async () => {
    const h = await commerceHarness(closers)
    const postId = await setup(h)
    // A public peer is not a proxy, so whatever it puts in these headers must not pick the bucket.
    const env = { incoming: { socket: { remoteAddress: "192.0.2.50" } } }
    const post = (i: number) =>
      h.app.request(
        `http://${HOST}/rpc/shop/blogComments/create`,
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-forwarded-for": `198.51.100.${i}`,
            "cf-connecting-ip": `203.0.113.${i}`,
          },
          body: JSON.stringify(comment(postId)),
        },
        env,
      )
    for (let i = 0; i < 10; i++) expect((await post(i)).status).toBe(200)
    expect((await post(10)).status).toBe(429)
  })
})
