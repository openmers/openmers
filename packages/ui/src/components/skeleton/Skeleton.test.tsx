import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { Skeleton } from "."

describe("Skeleton", () => {
  it("passes rest props and merges a consumer class", () => {
    render(<Skeleton data-testid="skeleton" className="h-4 w-24" />)

    const skeleton = screen.getByTestId("skeleton")
    expect(skeleton).toHaveAttribute("data-testid", "skeleton")
    expect(skeleton).toHaveClass("h-4", "w-24", "animate-shimmer")
  })
})
