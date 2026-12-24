import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { Avatar } from "./Avatar"

describe("Avatar", () => {
  it("shows the letters while there is no loaded image", () => {
    render(<Avatar src="https://example.com/broken.png" fallback="FK" />)

    expect(screen.getByText("FK")).toBeInTheDocument()
  })

  it("renders the fallback when no image is given", () => {
    render(<Avatar fallback="FK" />)

    const fallback = screen.getByText("FK")
    expect(fallback.tagName).toBe("SPAN")
  })
})
