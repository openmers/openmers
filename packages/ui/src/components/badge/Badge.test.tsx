import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { Badge } from "./Badge"

describe("Badge", () => {
  it.each([
    ["grey", "secondary"],
    ["green", "success"],
    ["yellow", "caution"],
    ["orange", "warning"],
    ["red", "destructive"],
    ["blue", "info"],
    ["purple", "magic"],
  ] as const)("shows %s in the %s tone", (color, tone) => {
    render(<Badge color={color}>Paid</Badge>)

    expect(screen.getByText("Paid")).toHaveAttribute("data-variant", tone)
  })

  it("marks how far along something is before the label", () => {
    render(<Badge progress="partial">Partially shipped</Badge>)

    const mark = screen.getByText("Partially shipped").querySelector("[data-progress=partial]")
    expect(mark).toHaveAttribute("aria-hidden", "true")
  })

  it("passes rest props to the underlying span", () => {
    render(
      <Badge data-testid="badge" title="Payment status">
        Paid
      </Badge>,
    )

    const badge = screen.getByTestId("badge")
    expect(badge).toHaveAttribute("title", "Payment status")
    expect(badge.tagName).toBe("SPAN")
  })

  it("merges a consumer class with the variant classes", () => {
    render(<Badge className="px-6 custom-class">Paid</Badge>)

    const badge = screen.getByText("Paid")
    expect(badge).toHaveClass("px-6", "custom-class")
    expect(badge).not.toHaveClass("px-2.5")
  })
})
