import { afterEach, describe, expect, it } from "vitest"
import { fakeProvider } from "../../features/agent/__testing__/fakeProvider"
import type { AgentRuntime } from "../../features/agent/runtime"
import { closeAll, harness, settle } from "./__testing__/harness"

afterEach(closeAll)

function lateProvider(slot: { current?: AgentRuntime["provider"] }): AgentRuntime {
  return {
    effort: "high",
    get provider() {
      if (!slot.current) throw new Error("no provider")
      return slot.current
    },
  }
}

async function runCalls(
  h: Awaited<ReturnType<typeof harness>>,
  slot: { current?: AgentRuntime["provider"] },
  calls: [string, string][],
) {
  const { body: session } = await h.call("agent/sessions/create", {})
  slot.current = fakeProvider([{ calls }, { text: "Done." }]).provider
  expect((await h.call("agent/send", { sessionId: session.id, text: "go" })).status).toBe(200)
  return settle(h.call, session.id)
}

const pageTranslations = (title: string) => [{ lang: "en", title, slug: title.toLowerCase() }]
const postTranslations = (title: string) => [{ lang: "en", title, slug: title.toLowerCase() }]

describe("checkpoint undo for pages and posts", () => {
  it("deletes created pages, restores updated fields/translations and skips a changed one", async () => {
    const slot: { current?: AgentRuntime["provider"] } = {}
    const h = await harness(lateProvider(slot))
    slot.current = fakeProvider([]).provider
    const restored = (
      await h.call("pages/create", {
        publicId: "pg_restored",
        robots: "index",
        translations: pageTranslations("Restored"),
      })
    ).body.publicId as string
    const touched = (
      await h.call("pages/create", {
        publicId: "pg_touched",
        robots: "index",
        translations: pageTranslations("Touched"),
      })
    ).body.publicId as string

    const view = await runCalls(h, slot, [
      [
        "pages_create",
        JSON.stringify({ publicId: "pg_undo_new", translations: pageTranslations("Fresh") }),
      ],
      [
        "pages_update",
        JSON.stringify({
          publicId: restored,
          version: 0,
          patch: { robots: "noindex" },
          translations: pageTranslations("Changed"),
        }),
      ],
      [
        "pages_update",
        JSON.stringify({ publicId: touched, version: 0, patch: { robots: "noindex" } }),
      ],
    ])
    // A human edits the touched page before undo, so its version no longer matches the after-image.
    expect(
      (
        await h.call("pages/update", {
          publicId: touched,
          version: 1,
          patch: { robots: "human" },
        })
      ).status,
    ).toBe(200)

    const seq = view.messages[0].seq as number
    const { body: result } = await h.call("agent/undo", {
      sessionId: view.session.id,
      messageSeq: seq,
    })
    expect(result).toEqual({
      undone: 2,
      skipped: [{ publicId: touched, reason: "changed by someone else" }],
    })
    expect((await h.call("pages/get", { publicId: "pg_undo_new" })).status).toBe(404)
    const afterRestored = (await h.call("pages/get", { publicId: restored })).body
    expect(afterRestored.robots).toBe("index")
    expect(afterRestored.translations[0].title).toBe("Restored")
    expect((await h.call("pages/get", { publicId: touched })).body.robots).toBe("human")
  })

  it("deletes created posts, restores updated fields/translations and skips a changed one", async () => {
    const slot: { current?: AgentRuntime["provider"] } = {}
    const h = await harness(lateProvider(slot))
    slot.current = fakeProvider([]).provider
    const restored = (
      await h.call("posts/create", {
        publicId: "ps_restored",
        authorName: "Original",
        translations: postTranslations("Restored"),
      })
    ).body.publicId as string
    const touched = (
      await h.call("posts/create", {
        publicId: "ps_touched",
        authorName: "Original",
        translations: postTranslations("Touched"),
      })
    ).body.publicId as string

    const view = await runCalls(h, slot, [
      [
        "posts_create",
        JSON.stringify({ publicId: "ps_undo_new", translations: postTranslations("Fresh") }),
      ],
      [
        "posts_update",
        JSON.stringify({
          publicId: restored,
          version: 0,
          patch: { authorName: "Changed" },
          translations: postTranslations("Changed"),
        }),
      ],
      [
        "posts_update",
        JSON.stringify({ publicId: touched, version: 0, patch: { authorName: "Changed" } }),
      ],
    ])
    expect(
      (
        await h.call("posts/update", {
          publicId: touched,
          version: 1,
          patch: { authorName: "Human" },
        })
      ).status,
    ).toBe(200)

    const seq = view.messages[0].seq as number
    const { body: result } = await h.call("agent/undo", {
      sessionId: view.session.id,
      messageSeq: seq,
    })
    expect(result).toEqual({
      undone: 2,
      skipped: [{ publicId: touched, reason: "changed by someone else" }],
    })
    expect((await h.call("posts/get", { publicId: "ps_undo_new" })).status).toBe(404)
    const afterRestored = (await h.call("posts/get", { publicId: restored })).body
    expect(afterRestored.authorName).toBe("Original")
    expect(afterRestored.translations[0].title).toBe("Restored")
    expect((await h.call("posts/get", { publicId: touched })).body.authorName).toBe("Human")
  })
})
