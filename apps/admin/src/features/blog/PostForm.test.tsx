import { screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { renderWithQuery } from "../../test/renderWithQuery"
import { PostForm } from "./PostForm"
import { emptyPost } from "./postsForm"

describe("PostForm cover", () => {
  it("renders the cover selector and previews the chosen image", () => {
    const values = { ...emptyPost(["en"]), coverMediaId: "med_1" }
    const { container } = renderWithQuery(
      <PostForm
        mode="create"
        values={values}
        errors={{}}
        canSave={false}
        pending={false}
        channelIds={[]}
        tagIds={[]}
        media={[{ publicId: "med_1", url: "https://media.test/public/cover.png" }]}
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
  it("puts title and body in main, status and SEO in the aside", () => {
    renderWithQuery(
      <PostForm
        mode="create"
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
    const mainColumn = title.closest(".lg\\:col-span-2")
    expect(mainColumn).not.toBeNull()
    expect(mainColumn?.contains(screen.getByText("Body"))).toBe(true)

    const status = screen.getByRole("combobox", { name: "Status" })
    const asideColumn = status.closest(".lg\\:sticky")
    expect(asideColumn).not.toBeNull()
    expect(asideColumn?.contains(screen.getByLabelText("Robots"))).toBe(true)
    expect(asideColumn?.contains(screen.getByLabelText("SEO title"))).toBe(true)
    expect(asideColumn?.contains(title)).toBe(false)
  })
})
