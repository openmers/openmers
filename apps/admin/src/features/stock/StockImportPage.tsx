import { Alert, toast } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { CsvFields, CsvResult } from "../../components/CsvImport"
import { SettingsForm } from "../../components/SettingsForm"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { NotFound } from "../shell/NotFound"
import { importStock, type StockImportResult } from "./importStock"

const EXAMPLE = "sku,location,on_hand\nMUG-1,Main warehouse,12"

/** Stock CSV import (sku, location, on_hand): read or paste, then apply; row errors are listed. */
export function StockImportPage() {
  const { can } = usePermissions()
  const queryClient = useQueryClient()
  const [text, setText] = useState("")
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
      <CsvFields
        id="stock-import"
        value={text}
        example={EXAMPLE}
        hint={m.columns_sku_location_on_hand()}
        onChange={changeText}
      />
      {result ? <CsvResult applied={result.applied} errors={result.errors} /> : null}
    </SettingsForm>
  )
}
