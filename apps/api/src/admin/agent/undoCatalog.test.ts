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

const translations = (name: string) => [{ lang: "en", name, slug: name.toLowerCase() }]

describe("checkpoint undo for collections and promotions", () => {
  it("deletes created collections, restores updated ones and skips a changed one", async () => {
    const slot: { current?: AgentRuntime["provider"] } = {}
    const h = await harness(lateProvider(slot))
    slot.current = fakeProvider([]).provider
    const restored = (
      await h.call("collections/create", {
        publicId: "col_restored",
        robots: "index",
        translations: translations("Restored"),
      })
    ).body.publicId as string
    const touched = (
      await h.call("collections/create", {
        publicId: "col_touched",
        robots: "index",
        translations: translations("Touched"),
      })
    ).body.publicId as string

    const view = await runCalls(h, slot, [
      [
        "collections_create",
        JSON.stringify({ publicId: "col_undo_new", translations: translations("Fresh") }),
      ],
      [
        "collections_update",
        JSON.stringify({
          publicId: restored,
          version: 0,
          patch: { robots: "noindex" },
          translations: translations("Changed"),
        }),
      ],
      [
        "collections_update",
        JSON.stringify({ publicId: touched, version: 0, patch: { robots: "noindex" } }),
      ],
    ])
    expect(
      (
        await h.call("collections/update", {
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
    expect((await h.call("collections/get", { publicId: "col_undo_new" })).status).toBe(404)
    const afterRestored = (await h.call("collections/get", { publicId: restored })).body
    expect(afterRestored.robots).toBe("index")
    expect(afterRestored.translations[0].name).toBe("Restored")
    expect((await h.call("collections/get", { publicId: touched })).body.robots).toBe("human")
  })

  it("deletes created promotions, restores updated fields and skips a changed one", async () => {
    const slot: { current?: AgentRuntime["provider"] } = {}
    const h = await harness(lateProvider(slot))
    slot.current = fakeProvider([]).provider
    const restored = (
      await h.call("promotions/create", { publicId: "prm_restored", name: "Restored", priority: 1 })
    ).body.publicId as string
    const touched = (
      await h.call("promotions/create", { publicId: "prm_touched", name: "Touched", priority: 1 })
    ).body.publicId as string

    const view = await runCalls(h, slot, [
      ["promotions_create", JSON.stringify({ publicId: "prm_undo_new", name: "Fresh" })],
      ["promotions_create", JSON.stringify({ publicId: "prm_undo_kept", name: "Kept" })],
      [
        "promotions_update",
        JSON.stringify({ publicId: restored, version: 0, patch: { priority: 5, name: "Changed" } }),
      ],
      [
        "promotions_update",
        JSON.stringify({ publicId: touched, version: 0, patch: { priority: 5 } }),
      ],
    ])
    expect(
      (
        await h.call("promotions/update", {
          publicId: touched,
          version: 1,
          patch: { priority: 9 },
        })
      ).status,
    ).toBe(200)
    // A human edits a promotion the agent created; undo must keep it.
    const kept = { publicId: "prm_undo_kept", version: 0, patch: { name: "Human" } }
    expect((await h.call("promotions/update", kept)).status).toBe(200)

    const seq = view.messages[0].seq as number
    const { body: result } = await h.call("agent/undo", {
      sessionId: view.session.id,
      messageSeq: seq,
    })
    expect(result).toEqual({
      undone: 2,
      skipped: [
        { publicId: touched, reason: "changed by someone else" },
        { publicId: "prm_undo_kept", reason: "changed by someone else" },
      ],
    })
    expect((await h.call("promotions/get", { publicId: "prm_undo_new" })).status).toBe(404)
    expect((await h.call("promotions/get", { publicId: "prm_undo_kept" })).body.name).toBe("Human")
    const afterRestored = (await h.call("promotions/get", { publicId: restored })).body
    expect(afterRestored.priority).toBe(1)
    expect(afterRestored.name).toBe("Restored")
    expect((await h.call("promotions/get", { publicId: touched })).body.priority).toBe(9)
  })
})
