import { describe, expect, it } from "vitest"
import { parseHostSearch } from "./hostSearch"

describe("parseHostSearch", () => {
  it("keeps known tabs and safe admin paths", () => {
    expect(parseHostSearch({ tab: "admin", path: "/orders" })).toEqual({
      tab: "admin",
      path: "/orders",
    })
    expect(parseHostSearch({ tab: "nope" })).toEqual({})
  })

  it("rejects the host's own routes and non-paths", () => {
    for (const path of ["", "orders", "/s/foo", "/?x=1", "/#top", "/"]) {
      expect(parseHostSearch({ path })).toEqual({})
    }
  })

  it("drops non-string paths and array tabs", () => {
    expect(parseHostSearch({ path: ["/orders"] })).toEqual({})
    expect(parseHostSearch({ path: 42 })).toEqual({})
    expect(parseHostSearch({ tab: ["admin"] })).toEqual({})
  })

  it("rejects protocol-relative, backslash and control-character paths", () => {
    for (const path of [
      "//evil.example",
      "\\\\evil.example",
      "/foo\\bar",
      "/ord\ters",
      "/ord\ners",
      "/ord\u0000ers",
      "/ord\u007fers",
    ]) {
      expect(parseHostSearch({ path }).path).toBeUndefined()
    }
  })
})
