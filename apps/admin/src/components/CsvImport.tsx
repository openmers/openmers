import {
  Badge,
  Hint,
  Input,
  Label,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Textarea,
} from "@openmers/ui"
import { useState } from "react"
import { serverLabel } from "../lib/serverText"
import { m } from "../paraglide/messages.js"

/** The CSV to import: a file, or text pasted or corrected by hand. */
export function CsvFields({
  id,
  value,
  example,
  hint,
  onChange,
}: {
  id: string
  value: string
  example: string
  hint: string
  onChange: (text: string) => void
}) {
  const [fileName, setFileName] = useState<string | null>(null)
  async function readFile(file: File | undefined) {
    if (!file) return
    setFileName(file.name)
    onChange(await file.text())
  }
  return (
    <>
      <div className="flex flex-col gap-1">
        <Label htmlFor={`${id}-file`}>{m.csv_file()}</Label>
        <Input
          id={`${id}-file`}
          type="file"
          accept=".csv,text/csv"
          onChange={(event) => void readFile(event.target.files?.[0])}
        />
        {fileName ? <Hint>{fileName}</Hint> : null}
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor={`${id}-text`}>{m.csv_text()}</Label>
        <Textarea
          id={`${id}-text`}
          rows={8}
          placeholder={example}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
        <Hint>{hint}</Hint>
      </div>
    </>
  )
}

/** What an import did, and every row it could not use. */
export function CsvResult({
  applied,
  unchanged,
  errors,
}: {
  applied: number
  unchanged?: number
  errors: { line: number; message: string }[]
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Badge color="green">{m.applied({ applied })}</Badge>
        {unchanged === undefined ? null : <Badge>{m.prices_unchanged({ count: unchanged })}</Badge>}
        <Badge color={errors.length > 0 ? "red" : "grey"}>
          {m.errors_2({ count: errors.length })}
        </Badge>
      </div>
      {errors.length > 0 ? (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHeaderCell>{m.line_2()}</TableHeaderCell>
                <TableHeaderCell>{m.error()}</TableHeaderCell>
              </TableRow>
            </TableHeader>
            <TableBody>
              {errors.map((row) => (
                <TableRow key={row.line}>
                  <TableCell>{row.line}</TableCell>
                  <TableCell>{serverLabel(row.message)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : null}
    </div>
  )
}
