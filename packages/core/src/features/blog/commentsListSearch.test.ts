import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { blogHarness, NOW } from "./__testing__/harness"
import { submitComment } from "./comments"
import { listBlogComments } from "./commentsList"
import { setBlogCommentsEnabled } from "./commentsSettings"
import { createPost } from "./createPost"

const actor = { type: "admin" as const, id: 1 }

describeOnTargets("admin blog comment list search", (getDb) => {
  it("matches name, email and body case-insensitively, with status and literal % _", async () => {
    const s = await blogHarness(getDb())
    const post = await createPost(s.ctx, {
      status: "published",
      translations: [{ lang: "en", title: "Hello" }],
    })
    await setBlogCommentsEnabled(s.p, s.channelA.id, true, NOW, actor)
    const submit = (authorName: string, authorEmail: string, body: string, now: number) =>
      submitComment(
        s.p,
        { channelId: s.channelA.id, postId: post.publicId, authorName, authorEmail, body },
        now,
      )
    const ada = await submit("Ada Lovelace", "ada@example.test", "Nice post", NOW)
    const bob = await submit("Bob 100%", "bob@example.test", "50% off_code", NOW + 1)
    const spam = await submit("Ada Spam", "ada2@example.test", "buy casino", NOW + 2)

    const ids = async (input: { status?: "pending" | "spam"; q?: string }) =>
      (
        await listBlogComments(s.p, {
          channelId: s.channelA.id,
          status: input.status ?? "pending",
          q: input.q,
        })
      ).items
        .map((i) => i.id)
        .sort()

    expect(await ids({ q: "LOVELACE" })).toEqual([ada.id])
    expect(await ids({ q: "BOB@EXAMPLE" })).toEqual([bob.id])
    expect(await ids({ q: "post" })).toEqual([ada.id])
    expect(await ids({ q: "  ada  " })).toEqual([ada.id])
    expect(await ids({ q: "50%" })).toEqual([bob.id])
    expect(await ids({ q: "_" })).toEqual([bob.id])
    expect(await ids({ q: "a_b" })).toEqual([])
    expect(await ids({ q: "%" })).toEqual([bob.id])
    expect(await ids({ status: "spam", q: "ada" })).toEqual([spam.id])
    expect(await ids({ q: "   " })).toEqual([ada.id, bob.id].sort())
  })
})
