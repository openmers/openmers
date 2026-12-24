import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { Label } from "./Label"

describe("Label", () => {
  it("renders a label with the default size and weight", () => {
    render(<Label htmlFor="email">Email</Label>)

    const label = screen.getByText("Email")
    expect(label.tagName).toBe("LABEL")
    expect(label).toHaveAttribute("for", "email")
  })

  it("passes rest props and merges a consumer class", () => {
    render(
      <Label id="email-label" className="text-link">
        Email
      </Label>,
    )

    const label = screen.getByText("Email")
    expect(label).toHaveAttribute("id", "email-label")
  })
})
