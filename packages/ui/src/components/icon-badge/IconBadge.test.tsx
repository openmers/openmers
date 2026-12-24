import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { IconBadge } from "./IconBadge"

const _colorClasses = [
  ["green", "bg-tag-green-bg"],
  ["red", "bg-tag-red-bg"],
  ["blue", "bg-tag-blue-bg"],
  ["orange", "bg-tag-orange-bg"],
  ["grey", "bg-tag-neutral-bg"],
  ["purple", "bg-tag-purple-bg"],
] as const

const icon = <svg aria-hidden="true" />

describe("IconBadge", () => {
  it("passes rest props and merges a consumer class", () => {
    render(
      <IconBadge data-testid="icon-badge" className="h-8 w-8">
        {icon}
      </IconBadge>,
    )

    const badge = screen.getByTestId("icon-badge")
    expect(badge).toHaveClass("h-8", "w-8")
    expect(badge).not.toHaveClass("h-6")
  })
})
