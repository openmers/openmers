import {
  Alert,
  Button,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from "@openmers/ui"
import { RefreshCw } from "@openmers/ui/icons"
import { m } from "../../paraglide/messages.js"
import { diffFields } from "./productConflict"
import type { ProductFormValues } from "./productFormState"

/** Version conflict: the server's current values next to the user's, then reload or overwrite. */
export function ConflictPanel({
  mine,
  server,
  pending,
  onReload,
  onOverwrite,
}: {
  mine: ProductFormValues
  server: ProductFormValues
  pending: boolean
  onReload: () => void
  onOverwrite: () => void
}) {
  const changed = diffFields(mine, server)
  return (
    <div className="flex flex-col gap-3">
      <Alert variant="warning">{m.someone_else_saved_this_product_while_you_were()}</Alert>
      <Table aria-label={m.conflicting_fields()}>
        <TableHeader>
          <TableRow>
            <TableHeaderCell>{m.field()}</TableHeaderCell>
            <TableHeaderCell>{m.your_value()}</TableHeaderCell>
            <TableHeaderCell>{m.current_value()}</TableHeaderCell>
          </TableRow>
        </TableHeader>
        <TableBody>
          {changed.map((row) => (
            <TableRow key={row.key}>
              <TableCell>{row.label}</TableCell>
              <TableCell>{row.mine || "-"}</TableCell>
              <TableCell>{row.server || "-"}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onReload}>
          <RefreshCw aria-hidden />
          {m.reload()}
        </Button>
        <Button type="button" variant="danger" isLoading={pending} onClick={onOverwrite}>
          {m.overwrite()}
        </Button>
      </div>
    </div>
  )
}
