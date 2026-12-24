import { type Editor, useEditorState } from "@tiptap/react"
import { Baseline, Bold, Italic, Underline } from "lucide-react"
import { useState } from "react"
import { m } from "../../paraglide/messages.js"
import { Button } from "../../ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "../../ui/popover"
import { cn } from "../../utils/cn"
import { Tool } from "./Tool"

type Props = { editor: Editor; disabled: boolean }

export function MarkTools({ editor, disabled }: Props) {
  const state = useEditorState({
    editor,
    selector: ({ editor }) => ({
      bold: editor.isActive("bold"),
      italic: editor.isActive("italic"),
      underline: editor.isActive("underline"),
    }),
  })
  const run = () => editor.chain().focus()
  return (
    <>
      <Tool
        label={m.bold()}
        active={state.bold}
        disabled={disabled}
        onClick={() => run().toggleBold().run()}
      >
        <Bold />
      </Tool>
      <Tool
        label={m.italic()}
        active={state.italic}
        disabled={disabled}
        onClick={() => run().toggleItalic().run()}
      >
        <Italic />
      </Tool>
      <Tool
        label={m.underline()}
        active={state.underline}
        disabled={disabled}
        onClick={() => run().toggleUnderline().run()}
      >
        <Underline />
      </Tool>
    </>
  )
}

// Written into the text itself, so these are fixed values and not theme names.
const COLORS = () => [
  { name: m.gray(), value: "#606060", className: "bg-[#606060]" },
  { name: m.red(), value: "#d82019", className: "bg-[#d82019]" },
  { name: m.orange(), value: "#c2510a", className: "bg-[#c2510a]" },
  { name: m.green(), value: "#078d4e", className: "bg-[#078d4e]" },
  { name: m.blue(), value: "#1650d0", className: "bg-[#1650d0]" },
  { name: m.purple(), value: "#6a42e9", className: "bg-[#6a42e9]" },
  { name: m.pink(), value: "#c0368f", className: "bg-[#c0368f]" },
]

export function ColorTool({ editor, disabled }: Props) {
  const [open, setOpen] = useState(false)
  const color = useEditorState({
    editor,
    selector: ({ editor }) => editor.getAttributes("textStyle").color as string | undefined,
  })
  function pick(next: string | null) {
    const chain = editor.chain().focus()
    if (next) chain.setColor(next).run()
    else chain.unsetColor().run()
    setOpen(false)
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Tool label={m.text_color()} active={Boolean(color)} disabled={disabled}>
          <Baseline />
        </Tool>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-auto flex-row items-center gap-1.5 p-2"
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        <Button type="button" variant="ghost" size="sm" onClick={() => pick(null)}>
          {m.default()}
        </Button>
        {COLORS().map(({ name, value, className }) => (
          <button
            key={value}
            type="button"
            aria-label={name}
            title={name}
            onClick={() => pick(value)}
            className={cn(
              "size-5 rounded-full outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid",
              className,
            )}
          />
        ))}
      </PopoverContent>
    </Popover>
  )
}
