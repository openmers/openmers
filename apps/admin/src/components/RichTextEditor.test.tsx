import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { RichTextEditor } from "./RichTextEditor"

vi.mock("@tinymce/tinymce-react", () => ({
  Editor: ({
    value,
    disabled,
    init,
    onEditorChange,
  }: {
    value: string
    disabled?: boolean
    init: unknown
    onEditorChange: (html: string) => void
  }) => (
    <textarea
      aria-label="Rich text"
      value={value}
      placeholder={(init as { placeholder?: string }).placeholder}
      data-toolbar-mode={(init as { toolbar_mode?: string }).toolbar_mode}
      data-convert-urls={String((init as { convert_urls?: boolean }).convert_urls)}
      data-toolbar={(init as { toolbar?: string }).toolbar}
      disabled={disabled}
      onChange={(event) => onEditorChange(event.target.value)}
    />
  ),
}))

describe("RichTextEditor", () => {
  it("keeps shop paths in links as they were typed", () => {
    render(<RichTextEditor value="" onChange={() => {}} />)
    expect(screen.getByLabelText("Rich text")).toHaveAttribute("data-convert-urls", "false")
  })

  it("forwards the HTML value and emits edited HTML", async () => {
    const onChange = vi.fn()
    render(<RichTextEditor value="<p>Hi</p>" placeholder="Write" onChange={onChange} />)
    const field = await screen.findByLabelText("Rich text")

    expect(field).toHaveValue("<p>Hi</p>")
    expect(field).toHaveAttribute("placeholder", "Write")
    const user = userEvent.setup()
    await user.type(field, "!")
    expect(onChange).toHaveBeenLastCalledWith("<p>Hi</p>!")
  })

  it("wraps the toolbar instead of overflowing it", async () => {
    render(<RichTextEditor value="" onChange={() => {}} />)
    const field = await screen.findByLabelText("Rich text")

    expect(field).toHaveAttribute("data-toolbar-mode", "wrap")
    const toolbar = field.getAttribute("data-toolbar") ?? ""
    for (const item of [
      "blocks",
      "bold",
      "italic",
      "underline",
      "forecolor",
      "alignleft",
      "aligncenter",
      "alignright",
      "link",
      "image",
      "media",
      "table",
      "bullist",
      "numlist",
      "outdent",
      "indent",
      "removeformat",
      "code",
    ]) {
      expect(toolbar.split(/\s+/)).toContain(item)
    }
  })

  it("disables the editor when requested", async () => {
    render(<RichTextEditor value="" disabled onChange={() => {}} />)
    expect(await screen.findByLabelText("Rich text")).toBeDisabled()
  })
})
