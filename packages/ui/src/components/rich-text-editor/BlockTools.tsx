import { type Editor, useEditorState } from "@tiptap/react"
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ChevronDown,
  List,
  ListIndentDecrease,
  ListIndentIncrease,
  ListOrdered,
} from "lucide-react"
import type { ReactNode } from "react"
import { m } from "../../paraglide/messages.js"
import { Button } from "../../ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "../../ui/dropdown-menu"
import { Tool } from "./Tool"

const LEVELS = [1, 2, 3, 4] as const

const blocks = () => [
  { value: "0", label: m.paragraph() },
  ...LEVELS.map((level) => ({ value: String(level), label: m.heading({ level }) })),
  { value: "quote", label: m.quote() },
]

const alignments = () => [
  { value: "left", label: m.left(), icon: AlignLeft },
  { value: "center", label: m.center(), icon: AlignCenter },
  { value: "right", label: m.right(), icon: AlignRight },
]

type Props = { editor: Editor; disabled: boolean }

function Choice({
  label,
  value,
  options,
  disabled,
  onChange,
  children,
}: {
  label: string
  value: string
  options: { value: string; label: string }[]
  disabled: boolean
  onChange: (value: string) => void
  children: ReactNode
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={disabled}
          aria-label={label}
          className="gap-0.5 text-muted-foreground"
        >
          {children}
          <ChevronDown />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        className="w-auto"
        // The focus goes back to the text, not to the button.
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        <DropdownMenuRadioGroup value={value} onValueChange={onChange}>
          {options.map((option) => (
            <DropdownMenuRadioItem key={option.value} value={option.value}>
              {option.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function BlockTool({ editor, disabled }: Props) {
  const block = useEditorState({
    editor,
    selector: ({ editor }) =>
      editor.isActive("blockquote")
        ? "quote"
        : String(LEVELS.find((level) => editor.isActive("heading", { level })) ?? 0),
  })
  function change(next: string) {
    const plain = editor.chain().focus().clearNodes()
    const level = LEVELS.find((item) => String(item) === next)
    if (next === "quote") plain.setBlockquote().run()
    else if (level) plain.setHeading({ level }).run()
    else plain.run()
  }
  return (
    <Choice
      label={m.text_style()}
      value={block}
      options={blocks()}
      disabled={disabled}
      onChange={change}
    >
      {blocks().find((item) => item.value === block)?.label}
    </Choice>
  )
}

export function AlignTool({ editor, disabled }: Props) {
  const align = useEditorState({
    editor,
    selector: ({ editor }) =>
      ["center", "right"].find((side) => editor.isActive({ textAlign: side })) ?? "left",
  })
  const Icon = alignments().find((item) => item.value === align)?.icon ?? AlignLeft
  return (
    <Choice
      label={m.alignment()}
      value={align}
      options={alignments()}
      disabled={disabled}
      onChange={(side) => {
        const chain = editor.chain().focus()
        if (side === "left") chain.unsetTextAlign().run()
        else chain.setTextAlign(side).run()
      }}
    >
      <Icon />
    </Choice>
  )
}

export function ListTools({ editor, disabled }: Props) {
  const state = useEditorState({
    editor,
    selector: ({ editor }) => ({
      bullets: editor.isActive("bulletList"),
      numbers: editor.isActive("orderedList"),
      canIndent: editor.can().sinkListItem("listItem"),
      canOutdent: editor.can().liftListItem("listItem"),
    }),
  })
  const run = () => editor.chain().focus()
  return (
    <>
      <Tool
        label={m.bulleted_list()}
        active={state.bullets}
        disabled={disabled}
        onClick={() => run().toggleBulletList().run()}
      >
        <List />
      </Tool>
      <Tool
        label={m.numbered_list()}
        active={state.numbers}
        disabled={disabled}
        onClick={() => run().toggleOrderedList().run()}
      >
        <ListOrdered />
      </Tool>
      {state.bullets || state.numbers ? (
        <>
          <Tool
            label={m.decrease_indent()}
            disabled={disabled || !state.canOutdent}
            onClick={() => run().liftListItem("listItem").run()}
          >
            <ListIndentDecrease />
          </Tool>
          <Tool
            label={m.increase_indent()}
            disabled={disabled || !state.canIndent}
            onClick={() => run().sinkListItem("listItem").run()}
          >
            <ListIndentIncrease />
          </Tool>
        </>
      ) : null}
    </>
  )
}
