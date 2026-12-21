import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { blogHarness, NOW } from "./__testing__/harness"
import { BlogCommentError, moderateBlogComment, stripHtml, submitComment } from "./comments"
import { listApprovedComments, listBlogComments } from "./commentsList"
import { getBlogCommentsSettings, setBlogCommentsEnabled } from "./commentsSettings"
import { createPost } from "./createPost"
import { getPost } from "./getPost"
import { updatePost } from "./updatePost"

const actor = { type: "admin" as const, id: 1 }

async function setup(getDb: () => Parameters<typeof blogHarness>[0] extends never ? never : any) {
  const s = await blogHarness(getDb())
  const created = await createPost(s.ctx, {
    status: "published",
    translations: [{ lang: "en", title: "Hello" }],
  })
  return { s, postId: created.publicId }
}

describeOnTargets("blog comments", (getDb) => {
  it("is off by default and rejects when disabled, per channel", async () => {
    const { s, postId } = await setup(getDb)
    expect(await getBlogCommentsSettings(s.p.db, s.channelA.id)).toEqual({
      enabled: false,
      commentNotify: true,
    })
    await expect(
      submitComment(s.p, { channelId: s.channelA.id, postId, authorName: "Ada", body: "Hi" }, NOW),
    ).rejects.toMatchObject({ code: "APP_DISABLED" })
    await expect(
      listApprovedComments(s.p, { channelId: s.channelA.id, postId, now: NOW }),
    ).rejects.toBeInstanceOf(BlogCommentError)

    await setBlogCommentsEnabled(s.p, s.channelA.id, true, NOW, actor)
    expect(await getBlogCommentsSettings(s.p.db, s.channelA.id)).toEqual({
      enabled: true,
      commentNotify: true,
    })
    expect(await getBlogCommentsSettings(s.p.db, s.channelB.id)).toEqual({
      enabled: false,
      commentNotify: true,
    })
    await expect(
      submitComment(s.p, { channelId: s.channelB.id, postId, authorName: "Ada", body: "Hi" }, NOW),
    ).rejects.toMatchObject({ code: "APP_DISABLED" })
  })

  it("flags spam by links, banned words or honeypot; strips HTML", async () => {
    const { s, postId } = await setup(getDb)
    await setBlogCommentsEnabled(s.p, s.channelA.id, true, NOW, actor)
    const submit = (body: string, honeypot = "") =>
      submitComment(
        s.p,
        { channelId: s.channelA.id, postId, authorName: "Ada", body, honeypot },
        NOW,
      )
    expect((await submit("One http://a.test two http://b.test three http://c.test")).status).toBe(
      "spam",
    )
    expect((await submit("great casino offer")).status).toBe("spam")
    expect((await submit("Hello", "http://spam.test")).status).toBe("spam")
    expect((await submit("<b>Nice</b> post")).status).toBe("pending")
    const html = await submit("<b>Nice</b> post")
    await setBlogCommentsEnabled(s.p, s.channelA.id, true, NOW + 1, actor)
    await moderateBlogComment(s.p, {
      channelId: s.channelA.id,
      commentId: html.id,
      status: "approved",
      actor,
      now: NOW,
    })
    const listed = await listApprovedComments(s.p, {
      channelId: s.channelA.id,
      postId,
      now: NOW,
    })
    expect(listed.items[0]).toMatchObject({ id: html.id, authorName: "Ada", body: "Nice post" })
    await expect(
      submitComment(s.p, { channelId: s.channelA.id, postId, authorName: "", body: "Hi" }, NOW),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" })
  })

  it("moves statuses through moderation and lists for admin", async () => {
    const { s, postId } = await setup(getDb)
    await setBlogCommentsEnabled(s.p, s.channelA.id, true, NOW, actor)
    const created = await submitComment(
      s.p,
      { channelId: s.channelA.id, postId, authorName: "Ada", body: "Hello" },
      NOW,
    )
    const pending = await listBlogComments(s.p, { channelId: s.channelA.id, status: "pending" })
    expect(pending.items).toHaveLength(1)
    expect(pending.items[0]).toMatchObject({ id: created.id, postId, status: "pending" })

    const approved = await moderateBlogComment(s.p, {
      channelId: s.channelA.id,
      commentId: created.id,
      status: "approved",
      actor,
      now: NOW + 1,
    })
    expect(approved).toEqual({ id: created.id, status: "approved", changed: true })
    const again = await moderateBlogComment(s.p, {
      channelId: s.channelA.id,
      commentId: created.id,
      status: "approved",
      actor,
      now: NOW + 2,
    })
    expect(again.changed).toBe(false)
    expect(
      (await listApprovedComments(s.p, { channelId: s.channelA.id, postId, now: NOW })).items,
    ).toHaveLength(1)

    await moderateBlogComment(s.p, {
      channelId: s.channelA.id,
      commentId: created.id,
      status: "rejected",
      actor,
      now: NOW + 3,
    })
    expect(
      (await listApprovedComments(s.p, { channelId: s.channelA.id, postId, now: NOW })).items,
    ).toEqual([])
    await expect(
      moderateBlogComment(s.p, {
        channelId: s.channelA.id,
        commentId: "bcm_missing",
        status: "spam",
        actor,
        now: NOW,
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" })
  })

  it("closes comments per post: closed rejects, open accepts, default is true", async () => {
    const { s, postId } = await setup(getDb)
    expect((await getPost(s.ctx, postId))?.commentsEnabled).toBe(true)
    await setBlogCommentsEnabled(s.p, s.channelA.id, true, NOW, actor)
    await updatePost(s.ctx, {
      publicId: postId,
      version: 0,
      patch: { commentsEnabled: false },
    })
    expect((await getPost(s.ctx, postId))?.commentsEnabled).toBe(false)
    await expect(
      submitComment(s.p, { channelId: s.channelA.id, postId, authorName: "Ada", body: "Hi" }, NOW),
    ).rejects.toMatchObject({ code: "APP_DISABLED" })
    await updatePost(s.ctx, {
      publicId: postId,
      version: 1,
      patch: { commentsEnabled: true },
    })
    const created = await submitComment(
      s.p,
      { channelId: s.channelA.id, postId, authorName: "Ada", body: "Hi" },
      NOW,
    )
    expect(created.status).toBe("pending")
  })

  it("queues one comment notice for pending comments, none for spam or with notify off", async () => {
    const { s, postId } = await setup(getDb)
    await setBlogCommentsEnabled(s.p, s.channelA.id, true, NOW, actor)
    const noticeCount = () =>
      Number(
        s.db
          .prepare("SELECT count(*) FROM outbox WHERE event = 'blog.comment.pending'")
          .pluck()
          .get() ?? 0,
      )
    await submitComment(
      s.p,
      { channelId: s.channelA.id, postId, authorName: "Ada", body: "Hello" },
      NOW,
    )
    expect(noticeCount()).toBe(1)
    await submitComment(
      s.p,
      { channelId: s.channelA.id, postId, authorName: "Ada", body: "great casino offer" },
      NOW,
    )
    expect(noticeCount()).toBe(1)
    const { setBlogCommentsSettings } = await import("./commentsSettings")
    await setBlogCommentsSettings(
      s.p,
      s.channelA.id,
      { enabled: true, commentNotify: false },
      NOW,
      actor,
    )
    await submitComment(
      s.p,
      { channelId: s.channelA.id, postId, authorName: "Ada", body: "Another" },
      NOW,
    )
    expect(noticeCount()).toBe(1)
  })
})

it("stripHtml removes complete tags but keeps text after an unclosed less-than sign", () => {
  expect(stripHtml("works if a<b and c")).toBe("works if a<b and c")
  expect(stripHtml("hi <b>there</b><script>x</script>")).toBe("hi therex")
})
