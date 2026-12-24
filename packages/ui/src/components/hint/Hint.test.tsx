import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { Hint } from "./Hint"

describe("Hint", () => {
  it("renders an informational hint by default", () => {
    render(<Hint>Use a valid email</Hint>)

    const hint = screen.getByText("Use a valid email")
    expect(hint.tagName).toBe("SPAN")
  })

  it("passes rest props to the span", () => {
    render(
      <Hint id="hint" role="note">
        Hint
      </Hint>,
    )

    expect(screen.getByRole("note")).toHaveAttribute("id", "hint")
  })

  it("merges a consumer class with the variant classes", () => {
    render(<Hint className="mt-1 custom-class">Hint</Hint>)

    expect(screen.getByText("Hint")).toHaveClass("mt-1", "custom-class", "text-muted-foreground")
  })
})
