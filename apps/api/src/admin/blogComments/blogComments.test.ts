import { createAdminUser } from "@openmers/test-utils"
import { describe, expect, it } from "vitest"
import { channelId, twoChannels } from "../__testing__/twoChannels"
import { cookieOf, HOST, NOW, pair } from "../products/__testing__/harness"

async function setup() {
  const t = await twoChannels()
  t.h.setup()
  await createAdminUser(t.h.sqlite.write, {
    publicId: "adm_blog_writer",
    email: "blog-writer@example.com",
    password: "blog-writer-123",
    role: {
      code: "wholesale_blog",
      permissions: ["pages:read", "pages:write", "settings:read", "settings:write"],
      channelId: channelId(t.h, "chn_wholesale"),
    },
    now: NOW,
  })
  const cookie = pair(
    cookieOf(
      await t.h.call("auth/login", {
        email: "blog-writer@example.com",
        password: "blog-writer-123",
      }),
    ),
  )
  const asWriter = (path: string, input: unknown, channel = "wholesale") =>
    t.send(path, input, { cookie, "x-openmers-channel": channel })
  const post = async (channel = "main") => {
    const input = {
      status: "published",
      publishedAt: NOW,
      translations: [{ lang: "en", title: `Hello ${channel}` }],
    }
    const res =
      channel === "wholesale"
        ? await asWriter("posts/create", input)
        : await t.asOwner("posts/create", input)
    if (res.status !== 200) throw new Error(`post create failed: ${res.status}`)
    return res.body.publicId as string
  }
  const comment = async (postId: string, channel = "main") => {
    const res = await t.h.app.request(`http://${HOST}/rpc/shop/blogComments/create`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-openmers-channel": channel },
      body: JSON.stringify({ postId, authorName: "Ada", body: "Nice post" }),
    })
    if (res.status !== 200) throw new Error(`comment create failed: ${res.status}`)
    return ((await res.json()) as { id: string }).id
  }
  const audit = (action: string) =>
    t.h.sqlite.write
      .prepare(
        "SELECT action, actor_type, entity_public_id, channel_id, before, after FROM audit_log WHERE action = ? ORDER BY seq",
      )
      .all(action) as {
      action: string
      actor_type: string
      entity_public_id: string
      channel_id: number | null
      before: string | null
      after: string | null
    }[]
  return { ...t, asWriter, post, comment, audit }
}

describe("admin blogComments routes", () => {
  it("401 unauthenticated and 403 without permission", async () => {
    const t = await setup()
    for (const [path, input] of [
      ["blogComments/settings/get", {}],
      ["blogComments/settings/update", { enabled: true, commentNotify: true }],
      ["blogComments/list", {}],
      ["blogComments/moderate", { id: "bcm_x", status: "approved" }],
    ] as const) {
      expect((await t.send(path, input)).status, path).toBe(401)
    }
    const noPerm = await createAdminUser(t.h.sqlite.write, {
      email: "noperm-blog@example.com",
      password: "noperm-blog-123",
      now: NOW,
    })
    expect(noPerm.publicId).toMatch(/^adm_/)
    const cookie = pair(
      cookieOf(
        await t.h.call("auth/login", {
          email: "noperm-blog@example.com",
          password: "noperm-blog-123",
        }),
      ),
    )
    for (const path of ["blogComments/settings/get", "blogComments/list"]) {
      expect((await t.send(path, {}, { cookie })).status, path).toBe(403)
    }
    expect(
      (await t.send("blogComments/moderate", { id: "bcm_x", status: "approved" }, { cookie }))
        .status,
    ).toBe(403)
  })

  it("settings are per channel and audited; list/moderate work in the request channel only", async () => {
    const t = await setup()
    const postId = await t.post("main")
    const mainChannel = channelId(t.h, "chn_main")

    expect((await t.asOwner("blogComments/settings/get", {})).body).toEqual({
      enabled: false,
      commentNotify: true,
    })
    expect(
      (await t.asOwner("blogComments/settings/update", { enabled: true, commentNotify: false }))
        .body,
    ).toEqual({ enabled: true, commentNotify: false })
    // Wholesale is still disabled; its own update is separate.
    expect((await t.asWriter("blogComments/settings/get", {})).body).toEqual({
      enabled: false,
      commentNotify: true,
    })
    expect(
      (await t.asWriter("blogComments/settings/update", { enabled: true, commentNotify: true }))
        .body,
    ).toEqual({ enabled: true, commentNotify: true })

    const settingsRows = t.audit("settings:write")
    expect(settingsRows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          entity_public_id: `channel:${mainChannel}:blog.comments`,
          actor_type: "admin",
        }),
        expect.objectContaining({
          channel_id: mainChannel,
          after: expect.stringContaining('"key":"blog.comments","value":true'),
        }),
      ]),
    )

    // A comment on the main-channel post: visible on main, hidden on wholesale.
    const id = await t.comment(postId)
    const listedMain = await t.asOwner("blogComments/list", { status: "pending" })
    expect(listedMain.status).toBe(200)
    expect(listedMain.body).toMatchObject({
      items: [expect.objectContaining({ id, postId, status: "pending" })],
    })
    expect((await t.asWriter("blogComments/list", { status: "pending" })).body).toMatchObject({
      items: [],
    })
    expect((await t.asWriter("blogComments/moderate", { id, status: "approved" })).status).toBe(404)
    expect((await t.asOwner("blogComments/moderate", { id, status: "approved" })).status).toBe(200)
    expect(t.audit("blogComments:moderate")).toEqual([
      expect.objectContaining({ actor_type: "admin", entity_public_id: id }),
    ])
    expect(JSON.parse(t.audit("blogComments:moderate")[0]?.before ?? "{}")).toEqual({
      status: "pending",
    })
    expect(JSON.parse(t.audit("blogComments:moderate")[0]?.after ?? "{}")).toEqual({
      status: "approved",
    })

    // Wholesale's own post/comment is moderated in wholesale.
    const wholesalePost = await t.post("wholesale")
    const wholesaleChannel = channelId(t.h, "chn_wholesale")
    expect(wholesalePost).toMatch(/^post_/)
    const wholesaleId = await t.comment(wholesalePost, "wholesale")
    // The approved main comment is out of the pending list; status and postId filter it back.
    const pendingMain = (await t.asOwner("blogComments/list", { status: "pending" })).body as {
      items: { id: string }[]
    }
    expect(pendingMain.items.map((i) => i.id)).toContain(wholesaleId)
    const approvedMain = (await t.asOwner("blogComments/list", { status: "approved", postId }))
      .body as {
      items: { id: string }[]
    }
    expect(approvedMain.items.map((i) => i.id)).toEqual([id])
    const wholesaled = (await t.asWriter("blogComments/list", { postId: wholesalePost })).body as {
      items: { id: string }[]
    }
    expect(wholesaled.items.map((i) => i.id)).toEqual([wholesaleId])
    expect(
      (await t.asWriter("blogComments/moderate", { id: wholesaleId, status: "spam" })).status,
    ).toBe(200)
    expect(t.audit("blogComments:moderate")).toHaveLength(2)
    expect(wholesaleChannel).toBeGreaterThan(mainChannel)
    // A comment on main's post is not reachable from wholesale.
    expect((await t.asWriter("blogComments/moderate", { id, status: "rejected" })).status).toBe(404)
  })

  it("moderating the same status is a no-op with no extra audit row", async () => {
    const t = await setup()
    const postId = await t.post("main")
    await t.asOwner("blogComments/settings/update", { enabled: true, commentNotify: true })
    const id = await t.comment(postId)
    expect((await t.asOwner("blogComments/moderate", { id, status: "spam" })).body).toEqual({
      id,
      status: "spam",
      changed: true,
    })
    expect((await t.asOwner("blogComments/moderate", { id, status: "spam" })).body).toEqual({
      id,
      status: "spam",
      changed: false,
    })
    expect(t.audit("blogComments:moderate")).toHaveLength(1)
    expect(
      (await t.asOwner("blogComments/moderate", { id: "bcm_missing", status: "approved" })).status,
    ).toBe(404)
  })
})
