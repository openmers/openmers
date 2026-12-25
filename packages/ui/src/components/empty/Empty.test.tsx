import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { Search } from "../../icons"
import { Empty } from "./Empty"

describe("Empty", () => {
  it("says what is missing and offers the way on", () => {
    render(
      <Empty icon={Search} title="No pages" description="Write the first one.">
        <button type="button">New page</button>
      </Empty>,
    )
    expect(screen.getByText("No pages")).toBeInTheDocument()
    expect(screen.getByText("Write the first one.")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "New page" })).toBeInTheDocument()
  })
})
