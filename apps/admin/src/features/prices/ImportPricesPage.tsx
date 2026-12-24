import { Alert, Skeleton, toast } from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { CsvFields, CsvResult } from "../../components/CsvImport"
import { SettingsForm } from "../../components/SettingsForm"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { NotFound } from "../shell/NotFound"
import { importPrices } from "./priceFile"
import type { PriceList } from "./priceForm"

/** Prices of one list from a CSV file, such as its own export after a round of changes. */
export function ImportPricesPage({ priceListId }: { priceListId: string }) {
  const canWrite = usePermissions().can("prices:write")
  const lists = useQuery(rpc.admin.priceLists.list.queryOptions({ input: {} }))
  if (lists.error) return <Alert variant="error">{toApiError(lists.error).message}</Alert>
  if (!lists.data) return <Skeleton className="h-96 w-full" />
  const list = lists.data.find((item) => item.publicId === priceListId)
  return list && canWrite ? <ImportForm list={list} /> : <NotFound />
}

function ImportForm({ list }: { list: PriceList }) {
  const queryClient = useQueryClient()
  const [text, setText] = useState("")
  const run = useMutation({
    mutationFn: () => importPrices(list, text),
    onSuccess: ({ applied, errors }) =>
      toast.success(m.price_import_result({ applied, count: errors.length })),
    // Also after an error: the parts before it were written.
    onSettled: () => queryClient.invalidateQueries({ queryKey: rpc.admin.prices.key() }),
  })
  return (
    <SettingsForm
      title={m.import_prices()}
      hint={m.import_prices_hint()}
      closeTo={`/settings/prices/${list.publicId}`}
      parent={list.name}
      canSave
      dirty={text.trim() !== "" && !run.data}
      isPending={run.isPending}
      saveLabel={m.import()}
      onSave={() => run.mutate()}
    >
      {run.error ? <Alert variant="error">{toApiError(run.error).message}</Alert> : null}
      <CsvFields
        id="price-import"
        value={text}
        example={"sku,price,compare_at\nMUG-1,24.90,29.90"}
        hint={m.columns_sku_price_compare_at()}
        onChange={(next) => {
          setText(next)
          run.reset()
        }}
      />
      {run.data ? <CsvResult {...run.data} /> : null}
    </SettingsForm>
  )
}
