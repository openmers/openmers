import { type Editor, useEditorState } from "@tiptap/react"
import { Table } from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../../ui/dropdown-menu"
import { Tool } from "./Tool"

export function TableTool({ editor, disabled }: { editor: Editor; disabled: boolean }) {
  const inside = useEditorState({ editor, selector: ({ editor }) => editor.isActive("table") })
  const run = () => editor.chain().focus()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Tool label="Table" active={inside} disabled={disabled}>
          <Table />
        </Tool>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-auto" onCloseAutoFocus={(event) => event.preventDefault()}>
        {inside ? (
          <>
            <DropdownMenuItem onSelect={() => run().addRowBefore().run()}>
              Add row above
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => run().addRowAfter().run()}>
              Add row below
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => run().addColumnBefore().run()}>
              Add column before
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => run().addColumnAfter().run()}>
              Add column after
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => run().deleteRow().run()}>Delete row</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => run().deleteColumn().run()}>
              Delete column
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onSelect={() => run().deleteTable().run()}>
              Delete table
            </DropdownMenuItem>
          </>
        ) : (
          <DropdownMenuItem onSelect={() => run().insertTable({ rows: 3, cols: 3 }).run()}>
            Insert table
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
