import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { renderWithQuery } from "../../test/renderWithQuery"
import { CollectionForm } from "./CollectionForm"
import { emptyCollection } from "./collectionsForm"

const inheritedFilters = [
  {
    publicId: "col_parent",
    name: "Parent collection",
    filters: [{ code: "inStock", args: {} }],
  },
]

function renderForm(overrides: {
  parentId?: string
  inheritFilters?: boolean
  canSave?: boolean
  onChange?: (values: ReturnType<typeof emptyCollection>) => void
}) {
  const values = {
    ...emptyCollection(["en"]),
    parentId: overrides.parentId ?? "col_parent",
    inheritFilters: overrides.inheritFilters ?? true,
  }
  const onChange = overrides.onChange ?? vi.fn()
  renderWithQuery(
    <CollectionForm
      mode="edit"
      values={values}
      errors={{}}
      canSave={overrides.canSave ?? true}
      pending={false}
      parents={[{ publicId: "col_parent", label: "Parent collection" }]}
      inheritedFilters={inheritedFilters}
      channelIds={[]}
      onChange={onChange}
      onChannelChange={() => undefined}
      onSubmit={() => undefined}
    />,
  )
  return { onChange }
}

describe("CollectionForm inherited filters", () => {
  it("lists the inherited chain and hints at the combined rule", () => {
    renderForm({})

    expect(screen.getByText("Inherit filters from parent")).toBeInTheDocument()
    expect(screen.getByText("Inherited from Parent collection")).toBeInTheDocument()
    expect(screen.getByText("In stock")).toBeInTheDocument()
    expect(
      screen.getByText(
        "Products must match this collection's own filters and every inherited filter.",
      ),
    ).toBeInTheDocument()
  })

  it("hides the block when inheritance is off and toggles the switch", async () => {
    const user = userEvent.setup()
    const { onChange } = renderForm({ inheritFilters: false })

    expect(screen.queryByText("Inherited from Parent collection")).not.toBeInTheDocument()
    await user.click(screen.getByRole("switch", { name: "Inherit filters from parent" }))
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ inheritFilters: true }))
  })

  it("hides the block without a parent", () => {
    renderForm({ parentId: "" })

    expect(screen.queryByText(/Inherited from/)).not.toBeInTheDocument()
  })
})

describe("CollectionForm two-column layout", () => {
  it("keeps names and descriptions in main and SEO in the aside card", () => {
    renderForm({})

    const name = screen.getByLabelText("Name")
    const mainColumn = name.closest(".lg\\:col-span-2")
    expect(mainColumn).not.toBeNull()
    expect(mainColumn?.contains(screen.getByText("Description"))).toBe(true)

    const seoHeading = screen.getByRole("heading", { name: "SEO" })
    const asideColumn = seoHeading.closest(".lg\\:sticky")
    expect(asideColumn).not.toBeNull()
    expect(asideColumn?.contains(screen.getByLabelText("SEO title"))).toBe(true)
    expect(asideColumn?.contains(name)).toBe(false)
  })
})
