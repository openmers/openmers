import { type Editor, useEditorState } from "@tiptap/react"
import { Link } from "lucide-react"
import { type FormEvent, useState } from "react"
import { m } from "../../paraglide/messages.js"
import { Button } from "../../ui/button"
import { Input } from "../../ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "../../ui/popover"
import { Tool } from "./Tool"

/** "example.com" gets https; paths, anchors, `{{variables}}` and other schemes stay as typed. */
export function linkAddress(typed: string): string {
  return /^([a-z][a-z\d+.-]*:|\/|#|\{\{)/i.test(typed) ? typed : `https://${typed}`
}

export function LinkTool({ editor, disabled }: { editor: Editor; disabled: boolean }) {
  const [open, setOpen] = useState(false)
  const [href, setHref] = useState("")
  const active = useEditorState({ editor, selector: ({ editor }) => editor.isActive("link") })

  function apply(event: FormEvent) {
    // The editor sits in a form of its own page; this one must not submit that.
    event.preventDefault()
    event.stopPropagation()
    const typed = href.trim()
    const chain = editor.chain().focus().extendMarkRange("link")
    if (!typed) chain.unsetLink().run()
    else if (editor.state.selection.empty && !active) {
      // With nothing selected there is no text to link, so the address becomes the text.
      const marks = [{ type: "link", attrs: { href: linkAddress(typed) } }]
      chain.insertContent({ type: "text", text: typed, marks }).run()
    } else chain.setLink({ href: linkAddress(typed) }).run()
    setOpen(false)
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setHref(editor.getAttributes("link").href ?? "")
        setOpen(next)
      }}
    >
      <PopoverTrigger asChild>
        <Tool label={m.link()} active={active} disabled={disabled}>
          <Link />
        </Tool>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="p-3"
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        <form className="flex gap-2" onSubmit={apply}>
          <Input
            aria-label={m.link_address()}
            placeholder="example.com"
            value={href}
            onChange={(event) => setHref(event.target.value)}
          />
          <Button type="submit" variant="secondary">
            {active && !href.trim() ? m.remove() : m.apply()}
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  )
}
