import { Alert, Button, Container, Heading, Hint, toast } from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Link, useNavigate } from "@tanstack/react-router"
import { type FormEvent, useState } from "react"
import { ChoiceField } from "../../components/ChoiceField"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { useChannelCurrency } from "../../lib/useChannelCurrency"
import { StockOrderDetails } from "./StockOrderDetails"
import { StockOrderLines } from "./StockOrderLines"
import {
  emptyDetails,
  type Line,
  type StockOrderKind,
  toDetails,
  toItems,
  words,
} from "./stockOrderForm"

const NONE = "none"

/** A new transfer or purchase order, saved as a draft. */
export function StockOrderNewPage({ kind }: { kind: StockOrderKind }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const text = words[kind]
  const transfer = kind === "transfer"
  const places = useQuery(rpc.admin.stock.locations.list.queryOptions({ input: {} })).data ?? []
  const suppliers = useQuery({
    ...rpc.admin.suppliers.list.queryOptions({ input: { limit: 100 } }),
    enabled: !transfer,
  }).data?.items
  const shopCurrency = useChannelCurrency()
  const [source, setSource] = useState("")
  const [target, setTarget] = useState("")
  const [supplier, setSupplier] = useState(NONE)
  const [lines, setLines] = useState<Line[]>([])
  const [details, setDetails] = useState(emptyDetails)

  const from = source || places[0]?.publicId || ""
  const targets = transfer ? places.filter((place) => place.publicId !== from) : places
  const to = targets.find((place) => place.publicId === target)?.publicId ?? targets[0]?.publicId
  const currency = transfer ? null : (shopCurrency ?? null)
  const items = toItems(lines, currency)
  const options = (list: typeof places) =>
    list.map((place) => ({ value: place.publicId, label: place.name }))

  const create = useMutation({
    mutationFn: (input: { items: NonNullable<typeof items>; to: string }) =>
      rpc.admin.stockOrders.create({
        kind,
        ...(transfer
          ? { sourceLocationPublicId: from }
          : { supplierId: supplier === NONE ? null : supplier, currency: currency ?? undefined }),
        locationPublicId: input.to,
        items: input.items,
        ...toDetails(details),
      }),
    onSuccess: ({ id }) => {
      toast.success("Draft saved")
      void queryClient.invalidateQueries({ queryKey: rpc.admin.stockOrders.key() })
      void navigate({ to: "/stock/orders/$stockOrderId", params: { stockOrderId: id } })
    },
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (items && to) create.mutate({ items, to })
  }

  return (
    <Container>
      <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
        <div className="flex flex-col gap-1">
          <Link to={text.path} className="txt-compact-small-plus hover:underline">
            ← {text.title}
          </Link>
          <Heading level="h2">New {text.one}</Heading>
        </div>
        {create.error ? <Alert variant="error">{toApiError(create.error).message}</Alert> : null}
        <div className="flex flex-wrap gap-3">
          {transfer ? (
            <ChoiceField
              id="stock-order-from"
              label="From"
              value={from}
              options={options(places)}
              disabled={create.isPending}
              onChange={setSource}
            />
          ) : (
            <ChoiceField
              id="stock-order-supplier"
              label="Supplier"
              value={supplier}
              options={[
                { value: NONE, label: "No supplier" },
                ...(suppliers ?? []).map((item) => ({ value: item.id, label: item.name })),
              ]}
              disabled={create.isPending}
              onChange={setSupplier}
            />
          )}
          <ChoiceField
            id="stock-order-to"
            label="To"
            value={to ?? ""}
            options={options(targets)}
            disabled={create.isPending}
            onChange={setTarget}
          />
        </div>
        {transfer && places.length === 1 ? (
          <Hint>A transfer needs a second location. Add one under Settings, Stock.</Hint>
        ) : null}
        <StockOrderLines lines={lines} currency={currency} onChange={setLines} />
        <StockOrderDetails values={details} disabled={create.isPending} onChange={setDetails} />
        <div>
          <Button type="submit" isLoading={create.isPending} disabled={!items || !to}>
            Save draft
          </Button>
        </div>
      </form>
    </Container>
  )
}
