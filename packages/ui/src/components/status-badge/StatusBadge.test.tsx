import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { StatusBadge } from "./StatusBadge"

describe("StatusBadge", () => {
  it("renders its label in a neutral badge by default", () => {
    render(<StatusBadge>Draft</StatusBadge>)

    const badge = screen.getByText("Draft")
    expect(badge).toHaveAttribute("data-variant", "secondary")
  })

  it("passes rest props and merges a consumer class", () => {
    render(
      <StatusBadge data-testid="status" className="ml-1 custom-class">
        Draft
      </StatusBadge>,
    )

    expect(screen.getByTestId("status")).toHaveClass("ml-1", "custom-class")
  })
})
