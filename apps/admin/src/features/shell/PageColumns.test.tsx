import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { PageColumns } from "./PageColumns"

describe("PageColumns", () => {
  it("renders main and aside slots in a wider two-column grid", () => {
    render(<PageColumns main={<p>main content</p>} aside={<p>aside content</p>} />)
    const main = screen.getByText("main content")
    const aside = screen.getByText("aside content")
    const grid = main.parentElement?.parentElement
    expect(grid).toHaveClass("mx-auto", "max-w-5xl", "lg:grid-cols-3")
    expect(main.parentElement).toHaveClass("lg:col-span-2", "flex-col", "gap-4")
    expect(aside.parentElement).toHaveClass("lg:sticky", "flex-col", "gap-4")
  })

  it("omits the aside column when no aside is given", () => {
    render(<PageColumns main={<p>only main</p>} />)
    const main = screen.getByText("only main")
    expect(main.parentElement?.parentElement?.children).toHaveLength(1)
  })
})
