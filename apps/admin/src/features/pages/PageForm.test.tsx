import { fireEvent, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { renderWithQuery } from "../../test/renderWithQuery"
import { PageForm } from "./PageForm"
import { emptyPage } from "./pagesForm"

describe("PageForm layout", () => {
  it("puts title and body in main, status in the aside, search texts behind the pencil", () => {
    renderWithQuery(
      <PageForm
        mode="create"
        heading="New page"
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

    const title = screen.getByLabelText("Title")
    const mainColumn = title.closest(".min-w-0.flex-1")
    expect(mainColumn).not.toBeNull()
    expect(mainColumn?.contains(screen.getByLabelText("Body"))).toBe(true)

    const status = screen.getByRole("combobox", { name: "Status" })
    const asideColumn = status.closest("aside")
    expect(asideColumn).not.toBeNull()
    expect(asideColumn?.contains(title)).toBe(false)

    expect(screen.queryByLabelText("Robots")).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Edit search engine listing" }))
    expect(mainColumn?.contains(screen.getByLabelText("Robots"))).toBe(true)
    expect(screen.getByLabelText("Meta description")).toBeInTheDocument()
  })
})
