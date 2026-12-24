import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import { Alert } from "./Alert"

const _variantClasses = [
  ["info", "text-tag-neutral-icon"],
  ["error", "text-tag-red-icon"],
  ["success", "text-tag-green-icon"],
  ["warning", "text-tag-orange-icon"],
] as const

describe("Alert", () => {
  it.each([
    ["error", "alert"],
    ["success", "status"],
    ["info", "status"],
    ["warning", null],
  ] as const)("gives the %s variant role %s", (variant, role) => {
    const { container } = render(<Alert variant={variant}>Heads up</Alert>)

    expect(container.firstElementChild?.getAttribute("role") ?? null).toBe(role)
  })

  it("lets callers override the role", () => {
    render(
      <Alert variant="error" role="note">
        Heads up
      </Alert>,
    )

    expect(screen.getByRole("note")).toHaveTextContent("Heads up")
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })

  it("hides itself after the dismiss button is used", async () => {
    const user = userEvent.setup()
    render(<Alert dismissible>Heads up</Alert>)

    await user.click(screen.getByRole("button", { name: "Dismiss" }))

    expect(screen.queryByText("Heads up")).not.toBeInTheDocument()
  })

  it("passes rest props and merges a consumer class", () => {
    render(
      <Alert data-testid="alert" className="mt-2 custom-class">
        Hi
      </Alert>,
    )

    expect(screen.getByTestId("alert")).toHaveClass("mt-2", "custom-class")
  })
})
