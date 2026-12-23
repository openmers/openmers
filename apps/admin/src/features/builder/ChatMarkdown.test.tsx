import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { adminHref } from "../../lib/basePath"
import { $adminScreen } from "./adminScreen"
import { ChatMarkdown } from "./ChatMarkdown"

describe("ChatMarkdown", () => {
  it("shows tables and lists, and opens admin links in the admin", () => {
    render(
      <ChatMarkdown>
        {"| Type | Value |\n|---|---|\n| TXT | v=spf1 |\n\n- [Draft](/settings/apps/drafts/sad_1)"}
      </ChatMarkdown>,
    )
    expect(screen.getByRole("cell", { name: "TXT" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Draft" })).toHaveAttribute(
      "href",
      adminHref("/settings/apps/drafts/sad_1"),
    )
  })

  it("opens admin links beside the chat, other links and ctrl-clicks as usual", () => {
    $adminScreen.set(null)
    render(
      <ChatMarkdown>{"[Product](/products/prod_1) [Docs](https://example.com/x)"}</ChatMarkdown>,
    )
    const product = screen.getByRole("link", { name: "Product" })
    expect(fireEvent.click(screen.getByRole("link", { name: "Docs" }))).toBe(true)
    expect(fireEvent.click(product, { ctrlKey: true })).toBe(true)
    expect($adminScreen.get()).toBeNull()
    expect(fireEvent.click(product)).toBe(false)
    expect($adminScreen.get()).toEqual({ path: "/products/prod_1" })
  })

  it("loads nothing by itself and runs no markup", () => {
    const { container } = render(
      <ChatMarkdown>
        {"![x](https://evil.test/?q=1) <img src=x onerror=alert(1)> [a](javascript:alert(1))"}
      </ChatMarkdown>,
    )
    expect(container.querySelector("img, script")).toBeNull()
    expect(container.querySelector('a[href^="javascript"]')).toBeNull()
  })
})
