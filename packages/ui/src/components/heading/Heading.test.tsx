import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { Heading } from "./Heading"

describe("Heading", () => {
  it("passes rest props to the underlying heading", () => {
    render(
      <Heading id="page-title" data-testid="heading">
        Orders
      </Heading>,
    )

    expect(screen.getByTestId("heading")).toHaveAttribute("id", "page-title")
  })
})
