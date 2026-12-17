// @vitest-environment jsdom
import { describe, expect, it } from "vitest"
import { buildSelector, pickText } from "./picker"

function query(selector: string): Element {
  const element = document.querySelector(selector)
  if (!element) throw new Error(`missing ${selector}`)
  return element
}

describe("store preview picker", () => {
  it("uses the element id when present", () => {
    document.body.innerHTML = '<div id="hero"><span>Buy</span></div>'
    expect(buildSelector(query("#hero"))).toBe("#hero")
  })

  it("builds a tag and nth-child chain when there is no id", () => {
    document.body.innerHTML =
      '<main><section><ul><li>One</li><li id="pick">Two</li></ul></section></main>'
    const element = query("li:nth-child(2)")
    element.removeAttribute("id")
    const selector = buildSelector(element)
    expect(selector).toBe(
      "main:nth-child(1) > section:nth-child(1) > ul:nth-child(1) > li:nth-child(2)",
    )
    expect(document.querySelector(selector)).toBe(element)
  })

  it("trims text, removes control characters and caps at 80 characters", () => {
    const element = document.createElement("button")
    element.textContent = `  Add\n\tto   cart ${"x".repeat(100)}  `
    const text = pickText(element)
    expect(text.startsWith("Add to cart")).toBe(true)
    expect(text).toHaveLength(80)
    expect([...text].every((ch) => ch.charCodeAt(0) >= 32 && ch.charCodeAt(0) !== 127)).toBe(true)
  })
})
