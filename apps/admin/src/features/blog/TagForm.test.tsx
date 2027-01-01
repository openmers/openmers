import { fireEvent, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { renderWithQuery } from "../../test/renderWithQuery"
import { TagForm } from "./TagForm"
import { emptyTag } from "./tagsForm"

describe("TagForm length caps", () => {
  it("caps name and slug inputs at 200 characters", () => {
    renderWithQuery(
      <TagForm
        mode="create"
        heading="New tag"
        values={emptyTag(["en"])}
        errors={{}}
        canSave
        pending={false}
        onChange={() => undefined}
        onSubmit={() => undefined}
      />,
    )

    expect(screen.getByLabelText("Name")).toHaveAttribute("maxlength", "200")
    fireEvent.click(screen.getByRole("button", { name: "Edit search engine listing" }))
    expect(screen.getByLabelText("Address ending (slug)")).toHaveAttribute("maxlength", "200")
  })
})
