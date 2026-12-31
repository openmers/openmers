import { render } from "@testing-library/react"
import { expect, it } from "vitest"
import { DotLoader } from "."

it("shows nine dots that a screen reader leaves out", () => {
  const { container } = render(<DotLoader className="size-4" />)
  const loader = container.firstElementChild
  expect(loader).toHaveAttribute("aria-hidden", "true")
  expect(loader).toHaveClass("size-4")
  expect(loader?.children).toHaveLength(9)
})
