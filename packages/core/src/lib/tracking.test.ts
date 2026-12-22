import { expect, it } from "vitest"
import { trackingTemplate, trackingUrl } from "./tracking"

it("turns a pasted page into a template and back for another parcel", () => {
  const template = trackingTemplate("https://carrier.example/t?no=AB%201&l=tr", "AB 1")
  expect(template).toBe("https://carrier.example/t?no={tracking_number}&l=tr")
  expect(trackingUrl(template, "CD/2")).toBe("https://carrier.example/t?no=CD%2F2&l=tr")
  expect(trackingUrl(template, null)).toBeNull()
})

it("keeps a page that does not hold the number", () => {
  const url = "https://carrier.example/parcel/9"
  expect(trackingTemplate(url, "AB1")).toBe(url)
  expect(trackingTemplate(url, undefined)).toBe(url)
  expect(trackingUrl(url, null)).toBe(url)
  expect(trackingUrl(null, "AB1")).toBeNull()
})
