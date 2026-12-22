import { expect, it } from "vitest"
import { changedLines } from "./changedLines"

it("leaves out the lines both texts start and end with", () => {
  expect(changedLines("a\nb\nc\n", "a\nx\ny\nc\n")).toEqual({
    removed: ["b"],
    added: ["x", "y"],
  })
  expect(changedLines("a\na", "a")).toEqual({ removed: ["a"], added: [] })
})

it("shows a new or a removed file whole", () => {
  expect(changedLines(null, "a\nb")).toEqual({ removed: [], added: ["a", "b"] })
  expect(changedLines("a", null)).toEqual({ removed: ["a"], added: [] })
})
