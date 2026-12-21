import { afterEach, describe, expect, it } from "vitest"
import { fakeProvider } from "../../features/agent/__testing__/fakeProvider"
import type { AgentRuntime } from "../../features/agent/runtime"
import { closeAll, harness, settle } from "./__testing__/harness"

afterEach(closeAll)

const METHOD = (code: string, name: string) => ({
  code,
  name,
  handlerCode: "cashOnDelivery",
  handlerArgs: { fee: 0 },
})

function lateProvider(slot: { current?: AgentRuntime["provider"] }): AgentRuntime {
  return {
    effort: "high",
    get provider() {
      if (!slot.current) throw new Error("no provider")
      return slot.current
    },
  }
}

describe("checkpoint undo for payment methods", () => {
  it("deletes created methods, restores updates and skips a method changed in between", async () => {
    const slot: { current?: AgentRuntime["provider"] } = {}
    const h = await harness(lateProvider(slot))
    slot.current = fakeProvider([]).provider
    const restored = (await h.call("paymentMethods/create", METHOD("cod_restored", "Restored")))
      .body.code as string
    const touched = (await h.call("paymentMethods/create", METHOD("cod_touched", "Touched"))).body
      .code as string

    const { body: session } = await h.call("agent/sessions/create", {})
    slot.current = fakeProvider([
      {
        calls: [
          ["payment_methods_create", JSON.stringify(METHOD("cod_undo_new", "Fresh"))],
          ["payment_methods_create", JSON.stringify(METHOD("cod_undo_kept", "Kept"))],
          [
            "payment_methods_update",
            JSON.stringify({ code: restored, patch: { name: "Changed", position: 4 } }),
          ],
          ["payment_methods_update", JSON.stringify({ code: touched, patch: { name: "Changed" } })],
        ],
      },
      { text: "Done." },
    ]).provider
    expect((await h.call("agent/send", { sessionId: session.id, text: "go" })).status).toBe(200)
    const view = await settle(h.call, session.id)
    // A human renames the touched method before undo; the stored snapshot no longer matches.
    expect(
      (await h.call("paymentMethods/update", { code: touched, patch: { name: "Human" } })).status,
    ).toBe(200)
    // A human edits a method the agent created; undo must keep it.
    const kept = { code: "cod_undo_kept", patch: { name: "Human" } }
    expect((await h.call("paymentMethods/update", kept)).status).toBe(200)

    const seq = view.messages[0].seq as number
    const { body: result } = await h.call("agent/undo", { sessionId: session.id, messageSeq: seq })
    expect(result).toEqual({
      undone: 2,
      skipped: [
        { publicId: touched, reason: "changed by someone else" },
        { publicId: "cod_undo_kept", reason: "changed by someone else" },
      ],
    })
    expect((await h.call("paymentMethods/get", { code: "cod_undo_new" })).status).toBe(404)
    expect((await h.call("paymentMethods/get", { code: "cod_undo_kept" })).body.name).toBe("Human")
    const afterRestored = (await h.call("paymentMethods/get", { code: restored })).body
    expect(afterRestored.name).toBe("Restored")
    expect(afterRestored.position).toBe(0)
    expect((await h.call("paymentMethods/get", { code: touched })).body.name).toBe("Human")
  })
})
