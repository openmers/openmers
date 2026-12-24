import { Image } from "@tiptap/extension-image"
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table"
import { TextAlign } from "@tiptap/extension-text-align"
import { Color, TextStyle } from "@tiptap/extension-text-style"
import { Placeholder } from "@tiptap/extensions"
import { StarterKit } from "@tiptap/starter-kit"
import { VariableNode } from "./variableNode"

/** What a shop text may hold; the server drops every other tag, so the editor does not offer them. */
export function editorExtensions(placeholder: string) {
  return [
    StarterKit.configure({
      code: false,
      codeBlock: false,
      horizontalRule: false,
      trailingNode: false,
      // The address stays as typed, e.g. "/c/coffee"; the server adds `rel`.
      link: { openOnClick: false, HTMLAttributes: { target: null, rel: null } },
    }),
    TextStyle,
    Color,
    TextAlign.configure({ types: ["heading", "paragraph"] }),
    Placeholder.configure({ placeholder }),
    Image.configure({ inline: true }),
    // Without the column widths the stock table writes into its style.
    Table.extend({
      renderHTML: ({ HTMLAttributes }) => ["table", HTMLAttributes, ["tbody", 0]],
    }).configure({ resizable: false }),
    TableRow,
    TableHeader,
    TableCell,
    VariableNode,
  ]
}
