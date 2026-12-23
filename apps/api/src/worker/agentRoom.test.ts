import { describe, expect, it, vi } from "vitest"
import { agentRoom, type KeepAlive, type RoomNamespace, roomFor } from "./agentRoom"

const post = (path: string, body: string, method = "POST") =>
  new Request(`https://shop.test/rpc/admin/${path}`, {
    method,
    ...(method === "POST" ? { body } : {}),
  })

describe("agent room", () => {
  it("sends what starts or follows a turn to the session's object, body intact", async () => {
    const rooms: RoomNamespace = {
      idFromName: (name) => name,
      get: (id) => ({ fetch: async (r) => new Response(`${id} ${await r.text()}`) }),
    }
    const body = JSON.stringify({ sessionId: "ags_1" })
    for (const path of ["agent/send", "agent/approve", "agent/events"]) {
      const request = post(path, body)
      const answer = await (await roomFor(request, rooms))?.fetch(request)
      expect(await answer?.text()).toBe(`ags_1 ${body}`)
    }
    // a trial fills its object's database, so it never meets a chat there
    const trial = post("storeApps/drafts/rehearse", JSON.stringify({ id: "ags_1", steps: [] }))
    expect(await (await (await roomFor(trial, rooms))?.fetch(trial))?.text()).toMatch(
      /^trial:ags_1 /,
    )
    expect(await roomFor(post("agent/sessions/get", body), rooms)).toBeNull()
    expect(await roomFor(post("agent/send", "not json"), rooms)).toBeNull()
    expect(await roomFor(post("agent/send", "", "GET"), rooms)).toBeNull()
    expect(await roomFor(post("agent/send", body))).toBeNull()
  })

  it("stays up through its alarm until the running turn has ended", async () => {
    const setAlarm = vi.fn(async () => {})
    let keep: KeepAlive = () => {}
    const Room = agentRoom(async (_request, _env, _ctx, keepAlive) => {
      keep = keepAlive
      return new Response("ok")
    })
    const room = new Room({ storage: { setAlarm }, waitUntil: () => {} }, {})
    await room.fetch(post("agent/send", "{}"))
    let fail = (_error: Error) => {}
    keep(
      new Promise((_resolve, reject) => {
        fail = reject
      }),
    )
    expect(setAlarm).toHaveBeenCalledOnce()
    let over = false
    const alarm = room.alarm().then(() => {
      over = true
    })
    await new Promise((resolve) => setTimeout(resolve, 5))
    expect(over).toBe(false)
    fail(new Error("turn failed"))
    await alarm
    expect(room.turns.size).toBe(0)
  })
})
