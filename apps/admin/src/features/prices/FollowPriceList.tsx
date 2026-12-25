import { Alert, Button, Checkbox, Container, Hint, Label, toast } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { SettingsSection } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { PriceRuleFields } from "./PriceRuleFields"
import type { PriceList } from "./priceForm"
import { readRule, taxNote, toRuleValues } from "./priceRule"
import { useDailyRate } from "./useDailyRate"

/** The list takes its prices from another list: rate, percentage and price ending. */
export function FollowPriceList({ list, lists }: { list: PriceList; lists: PriceList[] }) {
  const queryClient = useQueryClient()
  const [values, setValues] = useState(() => toRuleValues(list.follow))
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
  const source = sources.find((other) => other.publicId === values.source)
  const daily = useDailyRate(source?.currency, list.currency)
  const read = source ? readRule(values, source, list.currency, daily.rate) : null

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (read?.problem) return
    save.mutate({ publicId: list.publicId, follow: read?.rule ?? null, overwrite })
  }

  return (
    <SettingsSection title={m.price_rule()} hint={m.take_the_prices_from_another_list_and_keep()}>
      <Container>
        <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
          {save.error ? <Alert variant="error">{toApiError(save.error).message}</Alert> : null}
          <PriceRuleFields
            value={values}
            sources={sources}
            currency={list.currency}
            daily={daily}
            onChange={setValues}
          />
          {source && taxNote(source, list) ? <Hint>{taxNote(source, list)}</Hint> : null}
          {source ? (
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
          ) : null}
          {source || list.follow ? (
            <Button
              type="submit"
              className="self-start"
              disabled={save.isPending || Boolean(read?.problem)}
            >
              {m.save_rule()}
            </Button>
          ) : null}
        </form>
      </Container>
    </SettingsSection>
  )
}
