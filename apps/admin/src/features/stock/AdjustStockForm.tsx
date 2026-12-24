import {
  Alert,
  Button,
  Hint,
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
import { ChoiceField } from "../../components/ChoiceField"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import type { StockLevel } from "./stockForm"
import { reasonOptions, type StockReason } from "./stockReasons"

/** Signed manual adjustment at one location, with the reason kept in the stock history. */
export function AdjustStockForm({
  variantPublicId,
  levels,
  nameOf,
}: {
  variantPublicId: string
  levels: StockLevel[]
  nameOf: (location: string) => string
}) {
  const queryClient = useQueryClient()
  const [location, setLocation] = useState("")
  const [delta, setDelta] = useState("")
  const [reason, setReason] = useState<StockReason>("correction")
  const [note, setNote] = useState("")
  const [error, setError] = useState<string | null>(null)

  const selected = location || levels[0]?.location || ""
  const adjust = useMutation({
    mutationFn: (value: number) =>
      rpc.admin.stock.levels.adjust({
        variantPublicId,
        locationPublicId: selected,
        delta: value,
        reason,
        note: note.trim() || undefined,
      }),
    onSuccess: () => {
      toast.success(m.stock_adjusted())
      setDelta("")
      setNote("")
      setError(null)
      void queryClient.invalidateQueries({
        queryKey: rpc.admin.stock.levels.key(),
      })
    },
    onError: (failure) => setError(toApiError(failure).message),
  })

  const parsed = Number(delta)
  const valid = delta.trim() !== "" && Number.isInteger(parsed) && parsed !== 0
  const invalid = delta.trim() !== "" && !valid

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!valid || selected === "") return
    adjust.mutate(parsed)
  }

  return (
    <form className="flex flex-col gap-3" onSubmit={submit} noValidate>
      {error ? <Alert variant="error">{error}</Alert> : null}
      <div className="flex flex-col gap-1">
        <Label id="adjust-location-label">{m.location()}</Label>
        <Select value={selected} onValueChange={setLocation}>
          <SelectTrigger aria-labelledby="adjust-location-label">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {levels.map((level) => (
              <SelectItem key={level.location} value={level.location}>
                {nameOf(level.location)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="stock-delta">{m.delta()}</Label>
        <Input
          id="stock-delta"
          type="number"
          value={delta}
          placeholder={m.e_g_10_or_3()}
          aria-invalid={invalid ? true : undefined}
          aria-describedby={invalid ? "stock-delta-error" : undefined}
          onChange={(event) => setDelta(event.target.value)}
        />
        {invalid ? (
          <Hint id="stock-delta-error" variant="error">
            {m.enter_a_whole_number_other_than_zero()}
          </Hint>
        ) : null}
      </div>
      <ChoiceField
        id="stock-reason"
        label={m.reason()}
        value={reason}
        options={reasonOptions}
        disabled={adjust.isPending}
        onChange={(value) => setReason(value as StockReason)}
      />
      <div className="flex flex-col gap-1">
        <Label htmlFor="stock-note">{m.note_optional()}</Label>
        <Input
          id="stock-note"
          value={note}
          maxLength={300}
          onChange={(event) => setNote(event.target.value)}
        />
      </div>
      <div>
        <Button type="submit" isLoading={adjust.isPending} disabled={!valid || selected === ""}>
          {m.adjust_stock()}
        </Button>
      </div>
    </form>
  )
}
