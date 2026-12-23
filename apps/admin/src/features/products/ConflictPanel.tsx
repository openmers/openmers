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
      <Alert variant="warning">
        Someone else saved this product while you were editing. Compare the values below.
      </Alert>
      <Table aria-label="Conflicting fields">
        <TableHeader>
          <TableRow>
            <TableHeaderCell>Field</TableHeaderCell>
            <TableHeaderCell>Your value</TableHeaderCell>
            <TableHeaderCell>Current value</TableHeaderCell>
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
          Reload
        </Button>
        <Button type="button" variant="danger" isLoading={pending} onClick={onOverwrite}>
          Overwrite
        </Button>
      </div>
    </div>
  )
}
