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
      disabled={disabled}
      onChange={(event) => onEditorChange(event.target.value)}
    />
  ),
}))

describe("RichTextEditor", () => {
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

  it("disables the editor when requested", async () => {
    render(<RichTextEditor value="" disabled onChange={() => {}} />)
    expect(await screen.findByLabelText("Rich text")).toBeDisabled()
  })
})
