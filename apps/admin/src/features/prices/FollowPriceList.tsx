import {
  Alert,
  Button,
  Checkbox,
  Heading,
  Hint,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Text,
  toast,
} from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import type { PriceList } from "./priceForm"

const NONE = "none"

/** The list takes its prices from another list: rate, percentage and price ending. */
export function FollowPriceList({ list, lists }: { list: PriceList; lists: PriceList[] }) {
  const queryClient = useQueryClient()
  const follow = list.follow ?? null
  const [source, setSource] = useState(follow?.sourcePublicId ?? NONE)
  const [rate, setRate] = useState(String(follow?.rate ?? 1))
  const [percent, setPercent] = useState(String(follow?.percent ?? 0))
  const [ending, setEnding] = useState(follow?.ending == null ? "" : String(follow.ending))
  const [overwrite, setOverwrite] = useState(false)
  const save = useMutation({
    mutationFn: rpc.admin.priceLists.follow,
    onSuccess: () => {
      toast.success("Price rule saved")
      setOverwrite(false)
      void queryClient.invalidateQueries({ queryKey: rpc.admin.priceLists.key() })
      void queryClient.invalidateQueries({ queryKey: rpc.admin.prices.key() })
    },
  })
  const sources = lists.filter((other) => other.publicId !== list.publicId && !other.follow)
  const chosen = sources.find((other) => other.publicId === source)
  const converts = chosen !== undefined && chosen.currency !== list.currency
  const values = {
    rate: converts ? Number(rate) : 1,
    percent: Number(percent || 0),
    ending: ending.trim() === "" ? null : Number(ending),
  }
  const problem = !chosen
    ? null
    : !(values.rate > 0)
      ? "Enter an exchange rate above 0."
      : !(values.percent >= -99 && values.percent <= 1000)
        ? "Enter a percentage from -99 to 1000."
        : values.ending !== null &&
            !(Number.isInteger(values.ending) && values.ending >= 0 && values.ending <= 99)
          ? "The price ending is a whole number from 0 to 99."
          : null

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (problem) return
    save.mutate({
      publicId: list.publicId,
      follow: chosen ? { sourcePublicId: chosen.publicId, ...values } : null,
      overwrite,
    })
  }

  return (
    <form className="flex flex-col gap-3" onSubmit={submit} noValidate>
      <Heading level="h3">Price rule</Heading>
      <Text size="small" className="text-muted-foreground">
        Take the prices from another list and keep them in step with it. A price you type in below
        stays as you typed it.
      </Text>
      {save.error ? <Alert variant="error">{toApiError(save.error).message}</Alert> : null}
      <div className="flex flex-col gap-1">
        <Label id="follow-source-label">Take prices from</Label>
        <Select value={source} onValueChange={(value) => setSource(String(value))}>
          <SelectTrigger aria-labelledby="follow-source-label">
            <SelectValue>
              {chosen ? `${chosen.name} (${chosen.currency})` : "No list, prices are typed in"}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE}>No list, prices are typed in</SelectItem>
            {sources.map((other) => (
              <SelectItem key={other.publicId} value={other.publicId}>
                {other.name} ({other.currency})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {chosen ? (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            {converts ? (
              <div className="flex flex-col gap-1">
                <Label htmlFor="follow-rate">
                  1 {chosen.currency} in {list.currency}
                </Label>
                <Input
                  id="follow-rate"
                  inputMode="decimal"
                  value={rate}
                  onChange={(event) => setRate(event.target.value)}
                />
              </div>
            ) : null}
            <div className="flex flex-col gap-1">
              <Label htmlFor="follow-percent">Change (%)</Label>
              <Input
                id="follow-percent"
                inputMode="decimal"
                value={percent}
                onChange={(event) => setPercent(event.target.value)}
              />
              <Hint>-10 makes everything 10% cheaper.</Hint>
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="follow-ending">Prices end in</Label>
              <Input
                id="follow-ending"
                inputMode="numeric"
                placeholder="99"
                value={ending}
                onChange={(event) => setEnding(event.target.value)}
              />
              <Hint>99 gives 24.99. Empty: no rounding.</Hint>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Checkbox
              id="follow-overwrite"
              checked={overwrite}
              onCheckedChange={(checked) => setOverwrite(checked === true)}
            />
            <Label htmlFor="follow-overwrite">Also replace the prices typed in by hand</Label>
          </div>
        </>
      ) : null}
      {problem ? (
        <Hint variant="error" role="alert">
          {problem}
        </Hint>
      ) : null}
      {chosen || follow ? (
        <Button type="submit" className="self-start" disabled={save.isPending || problem !== null}>
          Save rule
        </Button>
      ) : null}
    </form>
  )
}
