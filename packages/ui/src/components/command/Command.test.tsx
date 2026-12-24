import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { Command } from "./Command"

describe("Command", () => {
  it("passes rest props and merges a consumer class", () => {
    render(
      <Command data-testid="cmd" className="px-6">
        <code>npm i</code>
      </Command>,
    )

    const command = screen.getByTestId("cmd")
    expect(command).toHaveClass("px-6")
    expect(command).not.toHaveClass("px-4")
  })
})
