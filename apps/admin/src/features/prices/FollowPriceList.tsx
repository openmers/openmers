import {
  Alert,
  Button,
  Checkbox,
  Container,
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
import { SettingsSection } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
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
      toast.success(m.price_rule_saved())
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
      ? m.enter_an_exchange_rate_above_0()
      : !(values.percent >= -99 && values.percent <= 1000)
        ? m.enter_a_percentage_from_99_to_1000()
        : values.ending !== null &&
            !(Number.isInteger(values.ending) && values.ending >= 0 && values.ending <= 99)
          ? m.the_price_ending_is_a_whole_number_from()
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
    <SettingsSection title={m.price_rule()} hint={m.take_the_prices_from_another_list_and_keep()}>
      <Container>
        <form className="flex flex-col gap-3" onSubmit={submit} noValidate>
          {save.error ? <Alert variant="error">{toApiError(save.error).message}</Alert> : null}
          <div className="flex flex-col gap-1">
            <Label id="follow-source-label">{m.take_prices_from()}</Label>
            <Select value={source} onValueChange={(value) => setSource(String(value))}>
              <SelectTrigger aria-labelledby="follow-source-label">
                <SelectValue>
                  {chosen ? `${chosen.name} (${chosen.currency})` : m.no_list_prices_are_typed_in()}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>{m.no_list_prices_are_typed_in()}</SelectItem>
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
                      {m.n1_in({ currency: chosen.currency, currency2: list.currency })}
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
                  <Label htmlFor="follow-percent">{m.change_2()}</Label>
                  <Input
                    id="follow-percent"
                    inputMode="decimal"
                    value={percent}
                    onChange={(event) => setPercent(event.target.value)}
                  />
                  <Hint>{m.n10_makes_everything_10_cheaper()}</Hint>
                </div>
                <div className="flex flex-col gap-1">
                  <Label htmlFor="follow-ending">{m.prices_end_in()}</Label>
                  <Input
                    id="follow-ending"
                    inputMode="numeric"
                    placeholder="99"
                    value={ending}
                    onChange={(event) => setEnding(event.target.value)}
                  />
                  <Hint>{m.n99_gives_24_99_empty_no_rounding()}</Hint>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="follow-overwrite"
                  checked={overwrite}
                  onCheckedChange={(checked) => setOverwrite(checked === true)}
                />
                <Label htmlFor="follow-overwrite">
                  {m.also_replace_the_prices_typed_in_by_hand()}
                </Label>
              </div>
            </>
          ) : null}
          {problem ? (
            <Hint variant="error" role="alert">
              {problem}
            </Hint>
          ) : null}
          {chosen || follow ? (
            <Button
              type="submit"
              className="self-start"
              disabled={save.isPending || problem !== null}
            >
              {m.save_rule()}
            </Button>
          ) : null}
        </form>
      </Container>
    </SettingsSection>
  )
}
