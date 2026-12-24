import {
  Alert,
  Badge,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Text,
} from "@openmers/ui"
import type { ImportResult } from "./productImportChunks"

type Shown = Pick<ImportResult, "counts" | "dryRun"> & {
  rows: { line: number; ok: boolean; code?: string | undefined; message?: string | undefined }[]
}

export function Counts({ result }: { result: Pick<Shown, "counts" | "dryRun"> }) {
  const { created, updated, unchanged, failed } = result.counts
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Badge color="green">
        {result.dryRun ? "To create" : "Created"} {created}
      </Badge>
      <Badge color="blue">
        {result.dryRun ? "To update" : "Updated"} {updated}
      </Badge>
      <Badge color="grey">Unchanged {unchanged}</Badge>
      <Badge color={failed > 0 ? "red" : "grey"}>Errors {failed}</Badge>
    </div>
  )
}

export function RowWarnings({ result }: { result: ImportResult }) {
  const warned = result.rows.flatMap((row) => (row.ok && row.warning ? [row] : []))
  const unknown = result.unknownTaxCategories ?? []
  if (warned.length === 0 && unknown.length === 0) return null
  return (
    <Alert variant="warning">
      {warned.map((row) => (
        <div key={row.line}>
          Line {row.line}: {row.warning}
        </div>
      ))}
      {unknown.map((item) => (
        <div key={`tax-${item.line}-${item.code}`}>
          Line {item.line}: unknown tax category code &quot;{item.code}&quot;
        </div>
      ))}
    </Alert>
  )
}

export function RowErrors({ result }: { result: Shown }) {
  const failed = result.rows.filter((row) => !row.ok)
  if (failed.length === 0) return null
  return (
    <div className="flex flex-col gap-2">
      <Text size="small" weight="plus">
        Row errors
      </Text>
      <div className="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell>Line</TableHeaderCell>
              <TableHeaderCell>Error</TableHeaderCell>
            </TableRow>
          </TableHeader>
          <TableBody>
            {failed.map((row) => (
              <TableRow key={row.line}>
                <TableCell>{row.line}</TableCell>
                <TableCell>
                  {row.ok ? null : `${row.code}${row.message ? `: ${row.message}` : ""}`}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
