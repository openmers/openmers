import { type Editor, EditorContent, useEditor } from "@tiptap/react"
import { CodeXml, RemoveFormatting } from "lucide-react"
import { type RefObject, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react"
import { m } from "../../paraglide/messages.js"
import { cn } from "../../utils/cn"
import { CodeEditor } from "../code-editor"
import { AlignTool, BlockTool, ListTools } from "./BlockTools"
import { editorExtensions } from "./extensions"
import { ImageTool, type UploadImage } from "./ImageTool"
import { ColorTool, MarkTools } from "./InlineTools"
import { LinkTool } from "./LinkTool"
import { toEditor, toStored } from "./storedHtml"
import { TableTool } from "./TableTool"
import { Tool, ToolDivider } from "./Tool"
import { VariableMenu } from "./VariableMenu"
import type { TextVariable } from "./variableChips"
import { type OpenMenu, variableMenu } from "./variableMenu"

export type RichTextEditorHandle = { insertVariable: (name: string) => void }

export type RichTextEditorProps = {
  value: string
  /** Runs with HTML; an empty text gives an empty string. Clean that HTML on the server. */
  onChange: (html: string) => void
  placeholder?: string
  disabled?: boolean
  className?: string
  "aria-label"?: string
  /** `{{variables}}` the text may hold; they show as blocks and are offered on typing @. */
  variables?: readonly TextVariable[]
  /** Only bold, italic, underline and links, for a text that goes out as a chat message. */
  marksOnly?: boolean
  /** Without it the text takes no images. */
  onUploadImage?: UploadImage
  imageAccept?: string
  ref?: RefObject<RichTextEditorHandle | null>
}

const NO_VARIABLES: readonly TextVariable[] = []

const TEXT_CLASS = [
  "min-h-0 flex-1 overflow-y-auto [scrollbar-width:thin] *:min-h-40 *:px-4 *:pt-1 *:pb-4 *:outline-none",
  "[&_.is-editor-empty:first-child]:before:pointer-events-none [&_.is-editor-empty:first-child]:before:float-start [&_.is-editor-empty:first-child]:before:h-0 [&_.is-editor-empty:first-child]:before:text-placeholder [&_.is-editor-empty:first-child]:before:content-[attr(data-placeholder)]",
  "[&_p]:my-1 [&_h1]:mt-3 [&_h1]:text-xl [&_h1]:font-medium [&_h2]:mt-3 [&_h2]:text-lg [&_h2]:font-medium [&_h3]:mt-2 [&_h3]:text-base [&_h3]:font-medium [&_h4]:mt-2 [&_h4]:font-medium",
  "[&_a]:text-link [&_a]:underline [&_ol]:list-decimal [&_ol]:ps-5 [&_ul]:list-disc [&_ul]:ps-5",
  "[&_blockquote]:my-2 [&_blockquote]:border-s-2 [&_blockquote]:border-border [&_blockquote]:ps-3 [&_blockquote]:text-muted-foreground",
  "[&_img]:inline [&_img]:max-w-full [&_img]:rounded-lg [&_img.ProseMirror-selectednode]:outline-2 [&_img.ProseMirror-selectednode]:outline-ring",
  "[&_table]:my-2 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-border [&_td]:px-2 [&_td]:py-0.5 [&_th]:border [&_th]:border-border [&_th]:bg-muted [&_th]:px-2 [&_th]:py-0.5 [&_th]:text-start [&_th]:font-medium [&_.selectedCell]:bg-accent",
  "[&_[data-variable]]:my-0.5 [&_[data-variable]]:inline-block [&_[data-variable]]:leading-5 [&_[data-variable]]:rounded-full [&_[data-variable]]:border [&_[data-variable]]:border-info-border [&_[data-variable]]:bg-info [&_[data-variable]]:px-2 [&_[data-variable]]:before:opacity-50 [&_[data-variable]]:before:content-['{{_'] [&_[data-variable]]:after:opacity-50 [&_[data-variable]]:after:content-['_}}'] [&_[data-variable]]:py-px [&_[data-variable]]:whitespace-nowrap [&_[data-variable]]:text-info-foreground [&_[data-variable].ProseMirror-selectednode]:outline-2 [&_[data-variable].ProseMirror-selectednode]:outline-ring",
].join(" ")

/** Formatted text, given and taken as HTML. */
export function RichTextEditor({
  value,
  onChange,
  placeholder = "",
  disabled = false,
  className,
  "aria-label": ariaLabel,
  variables = NO_VARIABLES,
  marksOnly = false,
  onUploadImage,
  imageAccept = "image/*",
  ref,
}: RichTextEditorProps) {
  const [source, setSource] = useState(false)
  const [menu, setMenu] = useState<OpenMenu | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const menuKey = useRef<(key: string) => boolean>(() => false)
  // What the page last got from here, so its echo does not reset the text under the cursor.
  const sent = useRef(value)
  const upload = useRef(onUploadImage)
  upload.current = onUploadImage

  const extensions = useMemo(
    () => [
      ...editorExtensions(placeholder),
      ...(variables.length > 0 ? [variableMenu(variables, setMenu, menuKey)] : []),
    ],
    [placeholder, variables],
  )
  const editor = useEditor(
    {
      editable: !disabled,
      content: toEditor(value, variables),
      extensions,
      editorProps: {
        attributes: {
          role: "textbox",
          "aria-multiline": "true",
          "aria-label": ariaLabel ?? (placeholder || "Text"),
        },
        handlePaste: (_, event) => takeFiles(event.clipboardData),
        handleDrop: (_, event, __, moved) => !moved && takeFiles(event.dataTransfer),
      },
      onUpdate: ({ editor }) => {
        sent.current = editor.isEmpty ? "" : toStored(editor.getHTML())
        onChange(sent.current)
      },
    },
    [extensions],
  )

  /** Pasted or dropped image files are uploaded; anything else is left to the editor. */
  function takeFiles(data: DataTransfer | null): boolean {
    const files = [...(data?.files ?? [])].filter((file) => file.type.startsWith("image/"))
    if (files.length === 0 || !upload.current) return false
    void insertFiles(files)
    return true
  }
  async function insertFiles(files: File[]) {
    for (const file of files) {
      const image = await upload.current?.(file)
      if (image) editor.chain().focus().setImage(image).run()
    }
  }

  // Follow changes made from outside, such as a template or a reset form.
  useEffect(() => {
    // oxlint-disable-next-line react-you-might-not-need-an-effect/no-event-handler -- the editor keeps its own document
    if (value === sent.current) return
    sent.current = value
    editor.commands.setContent(toEditor(value, variables), { emitUpdate: false })
  }, [editor, value, variables])

  useEffect(() => {
    editor.setEditable(!disabled, false)
  }, [editor, disabled])

  useImperativeHandle(
    ref,
    () => ({
      insertVariable(name) {
        const variable = variables.find((item) => item.name === name)
        if (!variable) return
        editor.chain().focus().insertContent({ type: "variable", attrs: variable }).run()
      },
    }),
    [editor, variables],
  )

  return (
    <div ref={box} className={cn("relative flex max-h-[70svh] flex-col", className)}>
      <div
        data-slot="rich-text-editor"
        data-disabled={disabled || undefined}
        className="squircle flex min-h-0 w-full flex-1 flex-col overflow-hidden rounded-(--radius-card) bg-card text-sm shadow-(--elevation-card) transition-shadow duration-100 has-[.tiptap:focus]:shadow-(--elevation-input-focus) data-disabled:bg-muted data-disabled:text-muted-foreground"
      >
        <div
          role="toolbar"
          aria-label={m.formatting()}
          className="flex min-h-11 shrink-0 flex-wrap items-center gap-0.5 px-3 py-1.5 text-muted-foreground"
        >
          {source ? null : (
            <Tools
              editor={editor}
              disabled={disabled}
              marksOnly={marksOnly}
              imageAccept={imageAccept}
              onUploadImage={onUploadImage}
            />
          )}
          {marksOnly ? null : (
            <Tool
              label={m.edit_html()}
              active={source}
              disabled={disabled}
              className="ms-auto"
              onClick={() => setSource(!source)}
            >
              <CodeXml />
            </Tool>
          )}
        </div>
        {source ? (
          <CodeEditor
            language="html"
            aria-label={m.html()}
            disabled={disabled}
            value={value}
            onChange={onChange}
            className="flex-1 rounded-none focus-within:shadow-none"
          />
        ) : (
          <EditorContent editor={editor} className={TEXT_CLASS} />
        )}
      </div>
      {menu ? <VariableMenu menu={menu} box={box} onKey={menuKey} /> : null}
    </div>
  )
}

function Tools({
  editor,
  disabled,
  marksOnly,
  imageAccept,
  onUploadImage,
}: {
  editor: Editor
  disabled: boolean
  marksOnly: boolean
  imageAccept: string
  onUploadImage?: UploadImage
}) {
  const parts = { editor, disabled }
  if (marksOnly)
    return (
      <>
        <MarkTools {...parts} />
        <LinkTool {...parts} />
      </>
    )
  return (
    <>
      <BlockTool {...parts} />
      <ToolDivider />
      <MarkTools {...parts} />
      <ColorTool {...parts} />
      <ToolDivider />
      <AlignTool {...parts} />
      <LinkTool {...parts} />
      {onUploadImage ? (
        <ImageTool {...parts} accept={imageAccept} onUpload={onUploadImage} />
      ) : null}
      <TableTool {...parts} />
      <ToolDivider />
      <ListTools {...parts} />
      <ToolDivider />
      <Tool
        label={m.clear_formatting()}
        disabled={disabled}
        onClick={() => editor.chain().focus().unsetAllMarks().clearNodes().run()}
      >
        <RemoveFormatting />
      </Tool>
    </>
  )
}
