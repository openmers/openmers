import {
  prompt,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Text,
  toast,
} from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { serverLabel } from "../../lib/serverText"
import { m } from "../../paraglide/messages.js"
import { taxNote } from "../prices/priceRule"
import { rateText, useDailyRate } from "../prices/useDailyRate"
import type { useVariantCells } from "./useVariantCells"

type Cells = ReturnType<typeof useVariantCells>

/** Whether a price in a further currency is typed in or follows the exchange rate. */
export function PriceSource({
  cells,
  variantId,
  sku,
  list,
}: {
  cells: Cells
  variantId: string
  sku: string
  list: Cells["lists"][number]
}) {
  const queryClient = useQueryClient()
  const main = cells.lists.find((other) => other.isDefault)
  const daily = useDailyRate(main?.currency, list.currency)
  const type = (value: string) => cells.type([variantId], list.publicId, value)
  const follow = useMutation({
    mutationFn: rpc.admin.priceLists.follow,
    onSuccess: async () => {
      // A price typed in by hand stays until this one is saved empty.
      if (cells.price(variantId, list) !== "") type("")
      toast.success(m.price_rule_saved())
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: rpc.admin.priceLists.key() }),
        queryClient.invalidateQueries({ queryKey: rpc.admin.prices.key() }),
      ])
    },
    onError: (error) => toast.error(serverLabel(toApiError(error).message)),
  })
  if (list.isDefault || !main || !cells.canPrice || !(list.follow || daily.rate)) return null

  async function choose(next: string) {
    if (next === "fixed") return type(cells.price(variantId, list))
    if (list.follow) return type("")
    if (!main || !daily.rate) return
    const confirmed = await prompt({
      title: m.price_by_rate_title({ currency: list.currency }),
      description: `${m.price_by_rate_text({
        currency: list.currency,
        rate: rateText(main.currency, list.currency, daily.rate),
      })} ${taxNote(main, list) ?? ""}`,
      confirmText: m.price_by_rate(),
    })
    if (!confirmed) return
    const rule = { rate: daily.rate, percent: 0, ending: null, autoRate: true }
    follow.mutate({
      publicId: list.publicId,
      follow: { ...rule, sourcePublicId: main.publicId },
    })
  }

  const byRate = cells.byRate(variantId, list)
  return (
    <div className="flex flex-col gap-1 pt-1">
      <Select
        size="small"
        value={byRate ? "rate" : "fixed"}
        disabled={!cells.loaded || follow.isPending}
        onValueChange={(next) => void choose(next)}
      >
        <SelectTrigger aria-label={m.price_source_of({ sku, currency: list.currency })}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="fixed">{m.fixed_price()}</SelectItem>
          <SelectItem value="rate">{m.price_by_rate()}</SelectItem>
        </SelectContent>
      </Select>
      {byRate && list.follow ? (
        <Text size="xsmall" className="text-muted-foreground">
          {rateText(main.currency, list.currency, list.follow.rate)}
        </Text>
      ) : null}
    </div>
  )
}
