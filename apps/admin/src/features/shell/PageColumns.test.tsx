import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { PageColumns } from "./PageColumns"

describe("PageColumns", () => {
  it("renders main and aside slots side by side, the second one flat", () => {
    render(<PageColumns main={<p>main content</p>} aside={<p>aside content</p>} />)
    const main = screen.getByText("main content")
    const aside = screen.getByText("aside content")
    expect(main.parentElement).toHaveClass("flex-1", "flex-col", "gap-4")
    expect(aside.parentElement).toBe(screen.getByRole("complementary"))
    expect(aside.parentElement).toHaveClass("@3xl:sticky", "divide-y")
  })

  it("omits the aside column when no aside is given", () => {
    render(<PageColumns main={<p>only main</p>} />)
    const main = screen.getByText("only main")
    expect(main.parentElement?.parentElement?.children).toHaveLength(1)
  })
})
