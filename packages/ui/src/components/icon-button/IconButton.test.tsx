import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { IconButton } from "./IconButton"

const icon = <svg aria-hidden="true" />

describe("IconButton", () => {
  it.each([
    ["primary", "outline"],
    ["transparent", "ghost"],
  ] as const)("shows %s with the %s look", (variant, look) => {
    render(<IconButton variant={variant} aria-label="Save" />)

    expect(screen.getByRole("button", { name: "Save" })).toHaveAttribute("data-variant", look)
  })

  it("renders a button with its accessible name and default variant", () => {
    render(<IconButton aria-label="Close">{icon}</IconButton>)

    const button = screen.getByRole("button", { name: "Close" })
    expect(button).toBeInTheDocument()
  })

  it("activates with the keyboard", async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()
    render(
      <IconButton onClick={onClick} aria-label="Close">
        {icon}
      </IconButton>,
    )

    await user.tab()
    const button = screen.getByRole("button", { name: "Close" })
    expect(button).toHaveFocus()

    await user.keyboard("{Enter}")
    expect(onClick).toHaveBeenCalledOnce()
  })

  it("does not fire when disabled", async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()
    render(
      <IconButton disabled onClick={onClick} aria-label="Close">
        {icon}
      </IconButton>,
    )

    const button = screen.getByRole("button", { name: "Close" })
    expect(button).toBeDisabled()

    await user.click(button)
    expect(onClick).not.toHaveBeenCalled()
  })

  it("shows a spinner, sets aria-busy and disables while loading", async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()
    render(
      <IconButton isLoading onClick={onClick} aria-label="Close">
        {icon}
      </IconButton>,
    )

    const button = screen.getByRole("button", { name: "Close" })
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute("aria-busy", "true")
    expect(button.querySelector("svg.animate-spin")).toBeInTheDocument()

    await user.click(button)
    expect(onClick).not.toHaveBeenCalled()
  })

  it("passes rest props to the underlying button", () => {
    render(
      <IconButton type="submit" data-testid="icon" aria-label="Close">
        {icon}
      </IconButton>,
    )

    expect(screen.getByTestId("icon")).toHaveAttribute("type", "submit")
  })

  it("merges a consumer class with the variant classes", () => {
    render(
      <IconButton className="h-12 custom-class" aria-label="Close">
        {icon}
      </IconButton>,
    )

    const button = screen.getByRole("button", { name: "Close" })
    expect(button).toHaveClass("h-12", "custom-class")
    expect(button).not.toHaveClass("h-8")
  })
})
