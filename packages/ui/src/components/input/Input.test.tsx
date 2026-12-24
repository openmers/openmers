import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import { Input } from "./Input"

describe("Input", () => {
  it("accepts typed text", async () => {
    const user = userEvent.setup()
    render(<Input aria-label="Email" />)

    await user.type(screen.getByRole("textbox"), "a@b.co")
    expect(screen.getByRole("textbox")).toHaveValue("a@b.co")
  })

  it("toggles password visibility", async () => {
    const user = userEvent.setup()
    render(<Input type="password" aria-label="Password" />)

    const input = screen.getByLabelText("Password")
    expect(input).toHaveAttribute("type", "password")

    await user.click(screen.getByRole("button", { name: "Show password" }))
    expect(input).toHaveAttribute("type", "text")

    await user.click(screen.getByRole("button", { name: "Hide password" }))
    expect(input).toHaveAttribute("type", "password")
  })

  it("passes rest props and merges a consumer class", () => {
    render(<Input placeholder="name@example.com" disabled className="h-10 custom-class" />)

    const input = screen.getByPlaceholderText("name@example.com")
    expect(input).toBeDisabled()
    expect(input).toHaveClass("h-10", "custom-class")
    expect(input).not.toHaveClass("h-8")
  })
})
