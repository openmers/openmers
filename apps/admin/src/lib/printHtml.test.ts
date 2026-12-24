import { expect, it, vi } from "vitest"
import { printHtml } from "./printHtml"

const frames = () => [...document.querySelectorAll("iframe")]

it("keeps the frame after asking to print, and drops it on the next print", () => {
  printHtml("<p>one</p>")
  const [first] = frames()
  const print = vi.fn()
  Object.defineProperty(first, "contentWindow", { value: { focus: vi.fn(), print } })
  first!.onload!(new Event("load"))

  expect(print).toHaveBeenCalledOnce()
  expect(frames()).toEqual([first])

  printHtml("<p>two</p>")
  expect(frames().map((frame) => frame.srcdoc)).toEqual(["<p>two</p>"])
})
