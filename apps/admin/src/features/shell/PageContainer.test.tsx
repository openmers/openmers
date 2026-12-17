import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { PageContainer } from "./PageContainer"

describe("PageContainer", () => {
  it("centers content at the Settings width with vertical spacing", () => {
    render(<PageContainer>content</PageContainer>)
    const wrapper = screen.getByText("content")
    expect(wrapper).toHaveClass("mx-auto", "max-w-3xl", "flex-col", "gap-4", "w-full")
  })
})
