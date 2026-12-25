import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { expect, it, vi } from "vitest"
import { PromptComposer, PromptComposerInput, PromptComposerSubmit, PromptComposerToolbar } from "."

function Example({ onSubmit, pending }: { onSubmit: (value: string) => void; pending?: boolean }) {
  const [value, setValue] = useState("")
  return (
    <PromptComposer value={value} onValueChange={setValue} onSubmit={onSubmit} pending={pending}>
      <PromptComposerInput aria-label="Message" />
      <PromptComposerToolbar>
        <PromptComposerSubmit aria-label="Send" />
      </PromptComposerToolbar>
    </PromptComposer>
  )
}

it("sends the trimmed text with Enter and breaks the line with Shift+Enter", async () => {
  const user = userEvent.setup()
  const onSubmit = vi.fn()
  render(<Example onSubmit={onSubmit} />)
  expect(screen.getByRole("button", { name: "Send" })).toBeDisabled()

  await user.type(screen.getByLabelText("Message"), "one{Shift>}{Enter}{/Shift}two ")
  expect(onSubmit).not.toHaveBeenCalled()
  await user.keyboard("{Enter}")
  expect(onSubmit).toHaveBeenCalledExactlyOnceWith("one\ntwo")
  expect(screen.getByLabelText("Message")).toHaveValue("one\ntwo ")
})

it("sends nothing while an answer is on its way", async () => {
  const user = userEvent.setup()
  const onSubmit = vi.fn()
  render(<Example onSubmit={onSubmit} pending />)
  await user.type(screen.getByLabelText("Message"), "next{Enter}")
  expect(screen.getByLabelText("Message")).toHaveValue("next")
  expect(onSubmit).not.toHaveBeenCalled()
})
