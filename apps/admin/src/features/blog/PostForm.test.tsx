import { fireEvent, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { renderWithQuery } from "../../test/renderWithQuery"
import { PostForm } from "./PostForm"
import { emptyPost } from "./postsForm"

describe("PostForm cover", () => {
  it("shows the stored cover", () => {
    const values = { ...emptyPost(["en"]), coverMediaId: "med_1" }
    const { container } = renderWithQuery(
      <PostForm
        mode="create"
        heading="New post"
        values={values}
        errors={{}}
        canSave={false}
        pending={false}
        channelIds={[]}
        tagIds={[]}
        cover={{ id: "med_1", url: "https://media.test/public/cover.png" }}
        onChange={() => undefined}
        onChannelChange={() => undefined}
        onTagChange={() => undefined}
        onSubmit={() => undefined}
      />,
    )

    expect(screen.getByText("Cover image")).toBeInTheDocument()
    expect(container.querySelector("img")?.getAttribute("src")).toBe(
      "https://media.test/public/cover.png",
    )
  })
})

describe("PostForm layout", () => {
  it("puts title and body in main, status in the aside, search texts behind the pencil", () => {
    renderWithQuery(
      <PostForm
        mode="create"
        heading="New post"
        values={emptyPost(["en"])}
        errors={{}}
        canSave
        pending={false}
        channelIds={[]}
        tagIds={[]}
        onChange={() => undefined}
        onChannelChange={() => undefined}
        onTagChange={() => undefined}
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

    fireEvent.click(screen.getByRole("button", { name: "Edit search engine listing" }))
    expect(mainColumn?.contains(screen.getByLabelText("Robots"))).toBe(true)
    expect(screen.getByLabelText("Page title")).toBeInTheDocument()
  })
})
