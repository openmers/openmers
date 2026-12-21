import { describe, expect, it } from "vitest"
import { twoChannels } from "../__testing__/twoChannels"

describe("channel-bound admin on admin/channels", () => {
  it("lists and reads only its own channel", async () => {
    const { asB, asOwner } = await twoChannels()
    const list = (await asB("channels/list", {})).body as { code: string }[]
    expect(list.map((x) => x.code)).toEqual(["wholesale"])
    expect(((await asOwner("channels/list", {})).body as unknown[]).length).toBe(2)

    expect((await asB("channels/get", { id: "chn_wholesale" })).status).toBe(200)
    expect((await asB("channels/get", { id: "chn_main" })).status).toBe(403)
    expect((await asOwner("channels/get", { id: "chn_main" })).status).toBe(200)
  })
})
