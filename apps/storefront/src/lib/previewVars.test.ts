import { describe, expect, it } from "vitest"
import { previewVars } from "./previewVars"
import { themeVarsStyle } from "./themeVarsStyle"

const style = (query: string) => themeVarsStyle(previewVars(new URL(`https://shop.test/${query}`)))

describe("previewVars", () => {
  it("reads the colors of a launch from the address", () => {
    expect(style("?om_colors=primary-aa0000.accent-fee")).toBe("--primary: #aa0000; --accent: #fee")
    expect(style("")).toBeUndefined()
  })

  it("lets nothing but the four colors through", () => {
    expect(style("?om_colors=radius-aa0000.primary-red;}body{.accent-000")).toBe("--accent: #000")
  })
})
