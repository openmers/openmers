import { describe, expect, it } from "vitest"
import { toReplyModel } from "./reviewReply"

const formatDate = (ms: number) => `t:${ms}`

describe("toReplyModel", () => {
  it("formats a present reply", () => {
    expect(toReplyModel({ body: "Thanks!", repliedAt: 123 }, formatDate)).toEqual({
      body: "Thanks!",
      dateText: "t:123",
    })
  })

  it("returns null when the reply is missing", () => {
    expect(toReplyModel(null, formatDate)).toBeNull()
    expect(toReplyModel(undefined, formatDate)).toBeNull()
  })
})
