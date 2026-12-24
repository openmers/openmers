import { type Editor, useEditorState } from "@tiptap/react"
import { Table } from "lucide-react"
import { m } from "../../paraglide/messages.js"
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
        <Tool label={m.table()} active={inside} disabled={disabled}>
          <Table />
        </Tool>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-auto" onCloseAutoFocus={(event) => event.preventDefault()}>
        {inside ? (
          <>
            <DropdownMenuItem onSelect={() => run().addRowBefore().run()}>
              {m.add_row_above()}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => run().addRowAfter().run()}>
              {m.add_row_below()}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => run().addColumnBefore().run()}>
              {m.add_column_before()}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => run().addColumnAfter().run()}>
              {m.add_column_after()}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => run().deleteRow().run()}>
              {m.delete_row()}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => run().deleteColumn().run()}>
              {m.delete_column()}
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onSelect={() => run().deleteTable().run()}>
              {m.delete_table()}
            </DropdownMenuItem>
          </>
        ) : (
          <DropdownMenuItem onSelect={() => run().insertTable({ rows: 3, cols: 3 }).run()}>
            {m.insert_table()}
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
