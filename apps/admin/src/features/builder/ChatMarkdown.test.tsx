import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { adminHref } from "../../lib/basePath"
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
