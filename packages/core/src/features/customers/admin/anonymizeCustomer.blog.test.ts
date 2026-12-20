import { describe, expect, it } from "vitest"
import { insertCustomer, NOW, setup } from "../merge/__testing__/seed"
import { anonymizeCustomer } from "./anonymizeCustomer"

describe("anonymizeCustomer blog comments", () => {
  it("clears the e-mail and name on the customer's comments, case-insensitively", async () => {
    const s = await setup()
    const c = insertCustomer(s.conn, { channelIds: [s.channelId] })
    s.conn.prepare("UPDATE customers SET email = 'an@x.com' WHERE id = ?").run(c.id)
    s.conn
      .prepare("INSERT INTO posts (public_id, created_at, updated_at) VALUES ('post_1', ?, ?)")
      .run(NOW, NOW)
    const comment = s.conn.prepare(
      `INSERT INTO blog_comments (public_id, post_id, author_name, author_email, body, created_at)
       VALUES (?, (SELECT id FROM posts), ?, ?, ?, ?)`,
    )
    comment.run("bcm_1", "Ann", "AN@X.com", "mine", NOW)
    comment.run("bcm_2", "Joan", "joan@x.com", "other", NOW)

    await anonymizeCustomer(s.platform, {
      customerPublicId: c.publicId,
      channelId: s.channelId,
      now: NOW,
    })

    expect(
      s.conn.prepare("SELECT author_name, author_email, body FROM blog_comments ORDER BY id").all(),
    ).toEqual([
      { author_name: "Anonymous", author_email: null, body: "mine" },
      { author_name: "Joan", author_email: "joan@x.com", body: "other" },
    ])
  })
})
