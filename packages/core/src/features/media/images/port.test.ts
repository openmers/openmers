import { describe, expect, it, vi } from "vitest"
import type { ImageProcessor } from "./port"
import { generateLadder } from "./port"

describe("generateLadder", () => {
  it("reports a failed resize, removes written sizes and returns []", async () => {
    const boom = new Error("resize failed")
    let calls = 0
    const processor = {
      resize: async () => {
        calls += 1
        if (calls === 2) throw boom
        return new Uint8Array([1])
      },
    } as unknown as ImageProcessor
    const storage = { put: vi.fn(async () => {}), delete: vi.fn(async () => {}) }
    const onError = vi.fn()

    const sizes = await generateLadder(
      processor,
      storage,
      { key: "public/a.jpg", width: 2000, bytes: async () => new Uint8Array([0]) },
      { onError },
    )

    expect(sizes).toEqual([])
    expect(onError).toHaveBeenCalledWith(boom)
    expect(storage.delete).toHaveBeenCalledWith("public/a_320.webp")
  })
})
