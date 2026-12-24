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
import { serverLabel } from "../../lib/serverText"
import { m } from "../../paraglide/messages.js"
import type { ImportResult } from "./productImportChunks"

type Shown = Pick<ImportResult, "counts" | "dryRun"> & {
  rows: { line: number; ok: boolean; code?: string | undefined; message?: string | undefined }[]
}

export function Counts({ result }: { result: Pick<Shown, "counts" | "dryRun"> }) {
  const { created, updated, unchanged, failed } = result.counts
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Badge color="green">
        {result.dryRun ? m.to_create() : m.created()} {created}
      </Badge>
      <Badge color="blue">
        {result.dryRun ? m.to_update() : m.updated()} {updated}
      </Badge>
      <Badge color="grey">{m.unchanged_2({ unchanged })}</Badge>
      <Badge color={failed > 0 ? "red" : "grey"}>{m.errors({ failed })}</Badge>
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
        <div key={row.line}>{m.line({ line: row.line, warning: row.warning ?? "" })}</div>
      ))}
      {unknown.map((item) => (
        <div key={`tax-${item.line}-${item.code}`}>
          {m.line_unknown_tax_category_code({ line: item.line, code: item.code })}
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
        {m.row_errors()}
      </Text>
      <div className="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell>{m.line_2()}</TableHeaderCell>
              <TableHeaderCell>{m.error()}</TableHeaderCell>
            </TableRow>
          </TableHeader>
          <TableBody>
            {failed.map((row) => (
              <TableRow key={row.line}>
                <TableCell>{row.line}</TableCell>
                <TableCell>
                  {row.ok
                    ? null
                    : `${row.code}${row.message ? `: ${serverLabel(row.message)}` : ""}`}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
