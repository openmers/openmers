import { act, renderHook } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"
import { $channel } from "../../lib/channel"
import type { ChannelOption } from "./ChannelsField"
import { useDefaultChannel } from "./useDefaultChannel"

afterEach(() => $channel.set(""))

const channels: ChannelOption[] = [
  { id: "chn_a", code: "a", isDefault: true },
  { id: "chn_b", code: "b" },
]

function render(options: ChannelOption[] | undefined) {
  return renderHook(({ list }) => useDefaultChannel(list), { initialProps: { list: options } })
}

describe("useDefaultChannel", () => {
  it("shows the active channel code", () => {
    $channel.set("b")
    expect(render(channels).result.current).toMatchObject({ channelIds: ["chn_b"], chosen: null })
  })

  it("shows the default channel without an active code, once the options are there", () => {
    const { result, rerender } = render(undefined)
    expect(result.current.channelIds).toEqual([])
    rerender({ list: channels })
    expect(result.current).toMatchObject({ channelIds: ["chn_a"], chosen: null })
  })

  it.each([[["chn_b"]], [[]]])("keeps the choice %j when the options are read again", (choice) => {
    const { result, rerender } = render(channels)
    act(() => result.current.choose(choice))
    rerender({ list: channels.map((channel) => ({ ...channel })) })
    expect(result.current).toMatchObject({ channelIds: choice, chosen: choice })
  })

  it("follows a channel switch until something is chosen", () => {
    const { result } = render(channels)
    act(() => $channel.set("b"))
    expect(result.current.channelIds).toEqual(["chn_b"])
  })
})
