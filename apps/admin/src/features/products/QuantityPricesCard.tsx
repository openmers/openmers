import {
  Alert,
  Button,
  Container,
  Heading,
  Hint,
  Label,
  NumberInput,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
} from "@openmers/ui"
import { Plus, Trash2 } from "@openmers/ui/icons"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { type StoredTier, type TierRow, tierChanges, toTierRows } from "./quantityPrices"
import { PriceInput } from "./VariantCells"

type List = Awaited<ReturnType<typeof rpc.admin.priceLists.list>>[number]

/** Lower prices for more pieces of one variant, list by list. */
export function QuantityPricesCard({ variantId }: { variantId: string }) {
  const { can } = usePermissions()
  const lists = useQuery({
    ...rpc.admin.priceLists.list.queryOptions({ input: {} }),
    enabled: can("prices:read"),
  })
  const [picked, setPicked] = useState<string | null>(null)
  // A list that follows another one takes its quantity prices from there too.
  const own = (lists.data ?? []).filter((list) => !list.follow && list.status !== "expired")
  const list =
    own.find((item) => item.publicId === picked) ??
    own.find((item) => item.isDefault) ??
    own.find((item) => item.type === "base") ??
    own[0]
  const prices = useQuery({
    ...rpc.admin.prices.get.queryOptions({
      input: { variantPublicIds: [variantId], priceListPublicIds: list ? [list.publicId] : [] },
    }),
    enabled: list !== undefined,
  })
  if (!list) return null
  const stored = prices.data?.filter((row) => row.minQty > 1)

  return (
    <Container className="flex flex-col gap-3">
      <Heading level="h2">{m.quantity_prices()}</Heading>
      <Hint>{m.a_lower_price_when_more_pieces_are_bought()}</Hint>
      {prices.error ? <Alert variant="error">{toApiError(prices.error).message}</Alert> : null}
      {own.length > 1 ? (
        <div className="flex flex-col gap-1">
          <Label htmlFor="quantity-price-list">{m.price_list()}</Label>
          <Select value={list.publicId} onValueChange={(value) => setPicked(String(value))}>
            <SelectTrigger id="quantity-price-list" aria-label={m.price_list()}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {own.map((item) => (
                <SelectItem key={item.publicId} value={item.publicId}>
                  {`${item.name} (${item.currency})`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}
      {stored ? (
        <Tiers
          key={`${list.publicId}:${JSON.stringify(stored.map((row) => [row.minQty, row.amount]))}`}
          list={list}
          variantId={variantId}
          stored={stored}
          canWrite={can("prices:write")}
        />
      ) : null}
    </Container>
  )
}

function Tiers({
  list,
  variantId,
  stored,
  canWrite,
}: {
  list: List
  variantId: string
  stored: StoredTier[]
  canWrite: boolean
}) {
  const queryClient = useQueryClient()
  const [rows, setRows] = useState(() => toTierRows(stored, list.currency))
  const [problem, setProblem] = useState<string | null>(null)
  const change = (id: string, patch: Partial<TierRow>) =>
    setRows((now) => now.map((row) => (row.id === id ? { ...row, ...patch } : row)))

  const save = useMutation({
    mutationFn: async () => {
      const changes = tierChanges(rows, stored, list.currency)
      if ("problem" in changes) throw new Error(changes.problem)
      const target = { priceListPublicId: list.publicId }
      if (changes.set.length > 0) {
        const items = changes.set.map((tier) => ({ variantPublicId: variantId, ...tier }))
        const failed = (await rpc.admin.prices.set({ ...target, items })).find((r) => !r.ok)
        if (failed && !failed.ok) throw new Error(failed.message ?? failed.code)
      }
      for (const minQty of changes.cleared) {
        await rpc.admin.prices.clear({ ...target, variantPublicIds: [variantId], minQty })
      }
    },
    onSuccess: () => {
      setProblem(null)
      toast.success(m.quantity_prices_saved())
    },
    onError: (failure) =>
      setProblem(
        failure instanceof Error && failure.constructor === Error
          ? failure.message
          : toApiError(failure).message,
      ),
    onSettled: () => queryClient.invalidateQueries({ queryKey: rpc.admin.prices.key() }),
  })

  return (
    <>
      {problem ? <Alert variant="error">{problem}</Alert> : null}
      {rows.map((row, index) => (
        <div key={row.id} className="flex items-end gap-3">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <Label htmlFor={`tier-${row.id}`}>{m.from_quantity()}</Label>
            <NumberInput
              id={`tier-${row.id}`}
              size="small"
              type="number"
              min={2}
              disabled={!canWrite}
              value={row.from}
              onChange={(event) => change(row.id, { from: event.target.value })}
            />
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <Label>{m.price_each()}</Label>
            <PriceInput
              label={m.price_each_in_row({ row: index + 1 })}
              list={list}
              disabled={!canWrite}
              value={row.price}
              onChange={(price) => change(row.id, { price })}
            />
          </div>
          {canWrite ? (
            <Button
              type="button"
              variant="transparent"
              size="small"
              onClick={() => setRows((now) => now.filter((item) => item.id !== row.id))}
            >
              <Trash2 aria-hidden />
              {m.remove_2()}
            </Button>
          ) : null}
        </div>
      ))}
      {canWrite ? (
        <div className="flex justify-between gap-3">
          <Button
            type="button"
            variant="secondary"
            size="small"
            onClick={() =>
              setRows((now) => [...now, { id: crypto.randomUUID(), from: "", price: "" }])
            }
          >
            <Plus aria-hidden />
            {m.add_quantity_price()}
          </Button>
          {rows.length > 0 || stored.length > 0 ? (
            <Button type="button" isLoading={save.isPending} onClick={() => save.mutate()}>
              {m.save_quantity_prices()}
            </Button>
          ) : null}
        </div>
      ) : null}
    </>
  )
}
