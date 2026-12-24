import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { InlineTip } from "./InlineTip"

const _barClasses = [
  ["info", "bg-tag-neutral-icon"],
  ["warning", "bg-tag-orange-icon"],
  ["error", "bg-tag-red-icon"],
  ["success", "bg-tag-green-icon"],
] as const

describe("InlineTip", () => {
  it("renders a label and its content", () => {
    render(<InlineTip label="Note">Use a real address</InlineTip>)

    expect(screen.getByText("Use a real address")).toBeInTheDocument()
  })

  it("passes rest props and merges a consumer class", () => {
    render(
      <InlineTip label="Note" className="mt-2 custom-class">
        Body
      </InlineTip>,
    )

    expect(screen.getByText("Note:").parentElement?.parentElement).toHaveClass(
      "mt-2",
      "custom-class",
    )
  })
})
