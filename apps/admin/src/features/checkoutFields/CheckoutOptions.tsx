import type { CheckoutOptions as Options } from "@openmers/contract"
import {
  Alert,
  Button,
  Container,
  Heading,
  Hint,
  Input,
  Label,
  Skeleton,
  Switch,
  Text,
  toast,
} from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"

/** Tips, order numbers and the quantity limit of the channel. */
export function CheckoutOptions() {
  const query = useQuery(rpc.admin.checkout.options.get.queryOptions())
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <Skeleton className="h-48 w-full" />
  return <OptionsForm key={JSON.stringify(query.data)} saved={query.data} />
}

/** "10, 15" → percents; `null` when something in it is not a whole percent. */
export function readPercents(text: string): number[] | null {
  const parts = text.split(/[\s,;%]+/).filter(Boolean)
  const percents = parts.map(Number)
  const valid = percents.every((value) => Number.isInteger(value) && value >= 1 && value <= 100)
  return valid && percents.length <= 4 ? percents : null
}

function OptionsForm({ saved }: { saved: Options }) {
  const queryClient = useQueryClient()
  const canWrite = usePermissions().can("settings:write")
  const [form, setForm] = useState({
    ...saved,
    tipPercents: saved.tipPercents.join(", "),
    maxQuantity: saved.maxQuantity === null ? "" : String(saved.maxQuantity),
  })
  const set = (patch: Partial<typeof form>) => setForm((current) => ({ ...current, ...patch }))
  const percents = readPercents(form.tipPercents)
  const save = useMutation({
    mutationFn: () =>
      rpc.admin.checkout.options.update({
        ...form,
        tipPercents: percents ?? saved.tipPercents,
        maxQuantity: form.maxQuantity === "" ? null : Number(form.maxQuantity),
      }),
    onSuccess: () => {
      toast.success(m.checkout_settings_saved())
      void queryClient.invalidateQueries({ queryKey: rpc.admin.checkout.options.get.key() })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  const year = form.orderYearly ? `${new Date().getFullYear()}-` : ""

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (percents) save.mutate()
  }

  return (
    <form onSubmit={submit}>
      <fieldset disabled={!canWrite || save.isPending} className="flex flex-col gap-3">
        <Container className="flex flex-col gap-4">
          <Heading level="h2">{m.tips()}</Heading>
          <div className="flex items-center gap-2">
            <Switch
              id="tipping"
              checked={form.tipping}
              onCheckedChange={(tipping) => set({ tipping })}
            />
            <Label htmlFor="tipping">{m.let_shoppers_add_a_tip_at_checkout()}</Label>
          </div>
          {form.tipping ? (
            <div className="flex max-w-lg flex-col gap-1">
              <Label htmlFor="tip-percents">{m.suggested_tips()}</Label>
              <Input
                id="tip-percents"
                value={form.tipPercents}
                onChange={(event) => set({ tipPercents: event.target.value })}
              />
              <Hint variant={percents ? "info" : "error"}>
                {m.up_to_four_whole_percents_like_10_15()}
              </Hint>
            </div>
          ) : null}
        </Container>
        <Container className="flex flex-col gap-4">
          <Heading level="h2">{m.order_numbers()}</Heading>
          <div className="grid max-w-lg grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <Label htmlFor="order-prefix">{m.prefix()}</Label>
              <Input
                id="order-prefix"
                maxLength={16}
                value={form.orderPrefix}
                onChange={(event) => set({ orderPrefix: event.target.value })}
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="order-suffix">{m.suffix()}</Label>
              <Input
                id="order-suffix"
                maxLength={16}
                value={form.orderSuffix}
                onChange={(event) => set({ orderSuffix: event.target.value })}
              />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Switch
              id="order-yearly"
              checked={form.orderYearly}
              onCheckedChange={(orderYearly) => set({ orderYearly })}
            />
            <Label htmlFor="order-yearly">{m.show_the_year_and_start_again_every_year()}</Label>
          </div>
          <Text size="small" className="text-muted-foreground">
            {m.next_orders_look_like_000001_earlier_orders_keep({
              orderPrefix: form.orderPrefix,
              year,
              orderSuffix: form.orderSuffix,
            })}
          </Text>
        </Container>
        <Container className="flex flex-col gap-4">
          <Heading level="h2">{m.quantity_limit()}</Heading>
          <div className="flex max-w-lg flex-col gap-1">
            <Label htmlFor="max-quantity">{m.most_pieces_of_one_item_in_a_cart()}</Label>
            <Input
              id="max-quantity"
              type="number"
              min={1}
              max={9999}
              placeholder={m.no_limit()}
              value={form.maxQuantity}
              onChange={(event) => set({ maxQuantity: event.target.value })}
            />
          </div>
        </Container>
        {canWrite ? (
          <div className="flex justify-end">
            <Button type="submit" isLoading={save.isPending} disabled={!percents}>
              {m.save()}
            </Button>
          </div>
        ) : null}
      </fieldset>
    </form>
  )
}
