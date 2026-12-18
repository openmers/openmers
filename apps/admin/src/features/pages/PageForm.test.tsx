import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { PageForm } from "./PageForm"
import { emptyPage } from "./pagesForm"

describe("PageForm layout", () => {
  it("puts title and body in main, status and SEO in the aside", () => {
    render(
      <PageForm
        mode="create"
        values={emptyPage(["en"])}
        errors={{}}
        canSave
        pending={false}
        channelIds={[]}
        onChange={() => undefined}
        onChannelChange={() => undefined}
        onSubmit={() => undefined}
      />,
    )

    const title = screen.getByLabelText("Title (en)")
    const mainColumn = title.closest(".lg\\:col-span-2")
    expect(mainColumn).not.toBeNull()
    expect(mainColumn?.contains(screen.getByText("Body (en)"))).toBe(true)

    const status = screen.getByRole("combobox", { name: "Status" })
    const asideColumn = status.closest(".lg\\:sticky")
    expect(asideColumn).not.toBeNull()
    expect(asideColumn?.contains(screen.getByLabelText("Robots"))).toBe(true)
    expect(asideColumn?.contains(screen.getByLabelText("SEO description (en)"))).toBe(true)
    expect(asideColumn?.contains(title)).toBe(false)
  })
})
