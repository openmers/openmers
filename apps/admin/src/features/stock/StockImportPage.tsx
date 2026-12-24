import {
  Alert,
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
  toast,
} from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { SettingsForm } from "../../components/SettingsForm"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { serverLabel } from "../../lib/serverText"
import { m } from "../../paraglide/messages.js"
import { NotFound } from "../shell/NotFound"
import { importStock, type StockImportResult } from "./importStock"

const EXAMPLE = "sku,location,on_hand\nMUG-1,Main warehouse,12"

/** Stock CSV import (sku, location, on_hand): read or paste, then apply; row errors are listed. */
export function StockImportPage() {
  const { can } = usePermissions()
  const queryClient = useQueryClient()
  const [text, setText] = useState("")
  const [fileName, setFileName] = useState<string | null>(null)
  const [result, setResult] = useState<StockImportResult | null>(null)
  const [error, setError] = useState<string | null>(null)

  const run = useMutation({
    mutationFn: () => importStock(text),
    onSuccess: (next) => {
      setError(null)
      setResult(next)
      toast.success(
        m.stock_import_rows_errors({ applied: next.applied, count: next.errors.length }),
      )
      void queryClient.invalidateQueries({ queryKey: rpc.admin.stock.levels.key() })
    },
    onError: (failure) => setError(toApiError(failure).message),
  })

  if (!can("stock:write")) return <NotFound />

  function changeText(value: string) {
    setText(value)
    setResult(null)
    setError(null)
  }
  async function readFile(file: File | undefined) {
    if (!file) return
    setFileName(file.name)
    changeText(await file.text())
  }

  return (
    <SettingsForm
      title={m.import_stock_from_csv()}
      hint={m.each_row_sets_the_absolute_on_hand_quantity()}
      closeTo="/settings/stock"
      canSave
      dirty={text.trim() !== "" && result === null}
      isPending={run.isPending}
      saveLabel={m.import()}
      onSave={() => run.mutate()}
    >
      {error ? <Alert variant="error">{error}</Alert> : null}
      <div className="flex flex-col gap-1">
        <Label htmlFor="stock-import-file">{m.csv_file()}</Label>
        <Input
          id="stock-import-file"
          type="file"
          accept=".csv,text/csv"
          onChange={(event) => void readFile(event.target.files?.[0])}
        />
        {fileName ? <Hint>{fileName}</Hint> : null}
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="stock-import-text">{m.csv_text()}</Label>
        <Textarea
          id="stock-import-text"
          rows={8}
          placeholder={EXAMPLE}
          value={text}
          onChange={(event) => changeText(event.target.value)}
        />
        <Hint>{m.columns_sku_location_on_hand()}</Hint>
      </div>
      {result ? (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge color="green">{m.applied({ applied: result.applied })}</Badge>
            <Badge color={result.errors.length > 0 ? "red" : "grey"}>
              {m.errors_2({ count: result.errors.length })}
            </Badge>
          </div>
          {result.errors.length > 0 ? (
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHeaderCell>{m.line_2()}</TableHeaderCell>
                    <TableHeaderCell>{m.error()}</TableHeaderCell>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {result.errors.map((row) => (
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
      ) : null}
    </SettingsForm>
  )
}
