import {
  Alert,
  Button,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
} from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import type { StockLevel, StockLocation } from "./stockForm"

type Option = { id: string; label: string }

function LocationSelect(props: {
  id: string
  label: string
  value: string
  options: Option[]
  onChange: (value: string) => void
}) {
  return (
    <div className="flex flex-col gap-1">
      <Label id={props.id}>{props.label}</Label>
      <Select value={props.value} onValueChange={props.onChange}>
        <SelectTrigger aria-labelledby={props.id}>
          <SelectValue placeholder={m.choose()} />
        </SelectTrigger>
        <SelectContent>
          {props.options.map((option) => (
            <SelectItem key={option.id} value={option.id}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

/** Moves unreserved units of one variant between two warehouses in a single step. */
export function TransferStockForm({
  variantPublicId,
  levels,
  locations,
}: {
  variantPublicId: string
  levels: StockLevel[]
  locations: StockLocation[]
}) {
  const queryClient = useQueryClient()
  const [source, setSource] = useState("")
  const [target, setTarget] = useState("")
  const [quantity, setQuantity] = useState("")

  const free = (id: string) => {
    const level = levels.find((item) => item.location === id)
    return level ? Math.max(0, level.onHand - level.reserved) : 0
  }
  const sources = locations.filter((location) => free(location.publicId) > 0)
  const from = source || sources[0]?.publicId || ""
  const targets = locations.filter((location) => location.publicId !== from)
  const to = (target !== from && target) || targets[0]?.publicId || ""
  const amount = Number(quantity)
  const valid = Number.isInteger(amount) && amount > 0 && amount <= free(from) && to !== ""

  const transfer = useMutation({
    mutationFn: () =>
      rpc.admin.stock.levels.transfer({
        variantPublicId,
        fromLocationPublicId: from,
        toLocationPublicId: to,
        quantity: amount,
      }),
    onSuccess: () => {
      toast.success(m.stock_moved())
      setQuantity("")
      void queryClient.invalidateQueries({ queryKey: rpc.admin.stock.levels.key() })
    },
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (valid) transfer.mutate()
  }

  return (
    <form className="flex flex-col gap-3" onSubmit={submit} noValidate>
      {transfer.error ? <Alert variant="error">{toApiError(transfer.error).message}</Alert> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <LocationSelect
          id="transfer-from-label"
          label={m.from()}
          value={from}
          onChange={setSource}
          options={sources.map(({ publicId, name }) => ({
            id: publicId,
            label: m.free_2({ name, publicId: free(publicId) }),
          }))}
        />
        <LocationSelect
          id="transfer-to-label"
          label={m.to_location()}
          value={to}
          onChange={setTarget}
          options={targets.map(({ publicId, name }) => ({ id: publicId, label: name }))}
        />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="transfer-quantity">{m.quantity()}</Label>
        <Input
          id="transfer-quantity"
          type="number"
          min={1}
          max={free(from)}
          value={quantity}
          onChange={(event) => setQuantity(event.target.value)}
        />
      </div>
      <div>
        <Button type="submit" isLoading={transfer.isPending} disabled={!valid}>
          {m.move_stock()}
        </Button>
      </div>
    </form>
  )
}
