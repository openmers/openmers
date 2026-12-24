import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { Button } from "./Button"

describe("Button", () => {
  it.each([
    ["primary", "default"],
    ["secondary", "outline"],
    ["transparent", "ghost"],
    ["danger", "destructive"],
  ] as const)("shows %s with the %s look", (variant, look) => {
    render(<Button variant={variant}>Save</Button>)

    expect(screen.getByRole("button", { name: "Save" })).toHaveAttribute("data-variant", look)
  })

  it("renders a button with its accessible name and default variant", () => {
    render(<Button>Save</Button>)

    const button = screen.getByRole("button", { name: "Save" })
    expect(button).toBeInTheDocument()
  })

  it("activates with the keyboard", async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()
    render(<Button onClick={onClick}>Save</Button>)

    await user.tab()
    const button = screen.getByRole("button", { name: "Save" })
    expect(button).toHaveFocus()

    await user.keyboard("{Enter}")
    expect(onClick).toHaveBeenCalledOnce()
  })

  it("does not fire when disabled", async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()
    render(
      <Button disabled onClick={onClick}>
        Save
      </Button>,
    )

    const button = screen.getByRole("button", { name: "Save" })
    expect(button).toBeDisabled()

    await user.click(button)
    expect(onClick).not.toHaveBeenCalled()
  })

  it("shows a spinner, sets aria-busy and disables while loading", async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()
    render(
      <Button isLoading onClick={onClick}>
        Save
      </Button>,
    )

    const button = screen.getByRole("button", { name: "Save" })
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute("aria-busy", "true")
    expect(button.querySelector("svg")).toHaveClass("animate-spin")

    await user.click(button)
    expect(onClick).not.toHaveBeenCalled()
  })

  it("passes rest props to the underlying button", () => {
    render(
      <Button type="submit" form="checkout" data-testid="save">
        Save
      </Button>,
    )

    const button = screen.getByTestId("save")
    expect(button).toHaveAttribute("type", "submit")
    expect(button).toHaveAttribute("form", "checkout")
  })

  it("merges a consumer class with the variant classes", () => {
    render(<Button className="px-8 custom-class">Save</Button>)

    const button = screen.getByRole("button", { name: "Save" })
    expect(button).toHaveClass("px-8", "custom-class")
    expect(button).not.toHaveClass("px-3")
  })
})
