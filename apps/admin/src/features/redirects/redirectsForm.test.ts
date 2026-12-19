import { describe, expect, it } from "vitest"
import { emptyRedirect, parseImport, validateRedirect } from "./redirectsForm"

describe("validateRedirect", () => {
  it("requires both paths", () => {
    expect(validateRedirect(emptyRedirect())).toBe("Both paths are required.")
    expect(validateRedirect({ fromPath: "/a", toPath: "  ", status: 301 })).toBe(
      "Both paths are required.",
    )
  })

  it("requires paths to start with a slash", () => {
    expect(validateRedirect({ fromPath: "a", toPath: "/b", status: 301 })).toBe(
      "Paths must start with /.",
    )
    expect(validateRedirect({ fromPath: "/a", toPath: "b", status: 302 })).toBe(
      "Paths must start with /.",
    )
  })

  it("rejects identical source and target", () => {
    expect(validateRedirect({ fromPath: " /same ", toPath: "/same", status: 301 })).toBe(
      "Source and target cannot be the same path.",
    )
  })

  it("limits paths to 500 characters", () => {
    const long = `/${"a".repeat(500)}`
    expect(validateRedirect({ fromPath: long, toPath: "/b", status: 301 })).toBe(
      "Paths must be at most 500 characters.",
    )
    expect(validateRedirect({ fromPath: "/a", toPath: long, status: 301 })).toBe(
      "Paths must be at most 500 characters.",
    )
  })

  it("accepts a valid redirect, ignoring surrounding whitespace", () => {
    expect(validateRedirect({ fromPath: " /old ", toPath: "/new", status: 301 })).toBeNull()
  })
})

describe("parseImport", () => {
  it("parses one pair per line, ignoring blank lines and comments", () => {
    expect(parseImport("# header\n\n/old /new\n  # note\n/another\t/target\r\n")).toEqual({
      items: [
        { fromPath: "/old", toPath: "/new" },
        { fromPath: "/another", toPath: "/target" },
      ],
    })
  })

  it("returns no items for empty or comment-only text", () => {
    expect(parseImport("")).toEqual({ items: [] })
    expect(parseImport("  \n# nothing here\n")).toEqual({ items: [] })
  })

  it("keeps a single-token line with an empty target, and drops extra columns", () => {
    expect(parseImport("/only\n/from /to ignored extra")).toEqual({
      items: [
        { fromPath: "/only", toPath: "" },
        { fromPath: "/from", toPath: "/to" },
      ],
    })
  })
})
