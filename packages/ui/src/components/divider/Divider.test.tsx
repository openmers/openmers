import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { Divider } from "./Divider"

describe("Divider", () => {
  it("renders a horizontal solid separator by default", () => {
    render(<Divider />)

    const divider = screen.getByRole("separator")
    expect(divider).toHaveAttribute("aria-orientation", "horizontal")
    expect(divider).toHaveClass("w-full", "border-t")
    expect(divider).not.toHaveClass("border-l")
  })

  it("renders a vertical solid separator", () => {
    render(<Divider orientation="vertical" />)

    const divider = screen.getByRole("separator")
    expect(divider).toHaveAttribute("aria-orientation", "vertical")
    expect(divider).toHaveClass("h-full", "border-l")
    expect(divider).not.toHaveClass("border-t")
  })
})
