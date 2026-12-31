// @vitest-environment jsdom
import { expect, it } from "vitest"
import { showTyped } from "./showTyped"

it("puts typed texts and colors in place, and leaves alone what holds more than a text", () => {
  document.body.innerHTML = `<div data-offer="off_1"><h2 data-offer-part="heading">Old</h2>
    <a data-offer-part="button">Go</a><button data-offer-part="code">A1<span>Copy</span></button></div>`
  const config = { heading: "<b>New</b>", buttonLabel: "Shop", code: "B2", accent: "#ff0000" }
  showTyped(document, "off_1", { ...config, badge: "Not there yet" })
  const root = document.querySelector<HTMLElement>("[data-offer]")
  expect(root?.querySelector("h2")?.textContent).toBe("<b>New</b>")
  expect(root?.querySelector("a")?.textContent).toBe("Shop")
  expect(root?.querySelector("button")?.textContent).toBe("A1Copy")
  expect(root?.style.getPropertyValue("--offer-accent")).toBe("#ff0000")
})
