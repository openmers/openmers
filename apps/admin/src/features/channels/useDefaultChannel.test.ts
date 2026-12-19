import { renderHook } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { $channel } from "../../lib/channel"
import type { ChannelOption } from "./ChannelsField"
import { useDefaultChannel } from "./useDefaultChannel"

afterEach(() => $channel.set(""))

const channels: ChannelOption[] = [
  { id: "chn_a", code: "a", isDefault: true },
  { id: "chn_b", code: "b" },
]

function render(value: string[], options: ChannelOption[] | undefined) {
  const onChange = vi.fn()
  const hook = renderHook(({ list }) => useDefaultChannel({ channels: list, value, onChange }), {
    initialProps: { list: options },
  })
  return { onChange, ...hook }
}

describe("useDefaultChannel", () => {
  it("ticks the active channel code", () => {
    $channel.set("b")
    const { onChange } = render([], channels)
    expect(onChange).toHaveBeenCalledWith(["chn_b"])
  })

  it("ticks the default channel without an active code", () => {
    const { onChange } = render([], channels)
    expect(onChange).toHaveBeenCalledWith(["chn_a"])
  })

  it("waits for the options to arrive", () => {
    const { onChange, rerender } = render([], undefined)
    expect(onChange).not.toHaveBeenCalled()
    rerender({ list: channels })
    expect(onChange).toHaveBeenCalledWith(["chn_a"])
  })

  it("does nothing after markTouched", () => {
    const { onChange, result, rerender } = render([], undefined)
    result.current.markTouched()
    rerender({ list: channels })
    expect(onChange).not.toHaveBeenCalled()
    expect(result.current.isTouched()).toBe(true)
  })

  it("does nothing when the value is already set", () => {
    const { onChange, result } = render(["chn_b"], channels)
    expect(onChange).not.toHaveBeenCalled()
    expect(result.current.isTouched()).toBe(false)
  })
})
