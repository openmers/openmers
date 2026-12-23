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
      toast.success("Checkout settings saved")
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
          <Heading level="h2">Tips</Heading>
          <div className="flex items-center gap-2">
            <Switch
              id="tipping"
              checked={form.tipping}
              onCheckedChange={(tipping) => set({ tipping })}
            />
            <Label htmlFor="tipping">Let shoppers add a tip at checkout</Label>
          </div>
          {form.tipping ? (
            <div className="flex max-w-lg flex-col gap-1">
              <Label htmlFor="tip-percents">Suggested tips (%)</Label>
              <Input
                id="tip-percents"
                value={form.tipPercents}
                onChange={(event) => set({ tipPercents: event.target.value })}
              />
              <Hint variant={percents ? "info" : "error"}>
                Up to four whole percents, like 10, 15, 20. A shopper can also type an amount.
              </Hint>
            </div>
          ) : null}
        </Container>
        <Container className="flex flex-col gap-4">
          <Heading level="h2">Order numbers</Heading>
          <div className="grid max-w-lg grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <Label htmlFor="order-prefix">Prefix</Label>
              <Input
                id="order-prefix"
                maxLength={16}
                value={form.orderPrefix}
                onChange={(event) => set({ orderPrefix: event.target.value })}
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="order-suffix">Suffix</Label>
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
            <Label htmlFor="order-yearly">Show the year and start again every year</Label>
          </div>
          <Text size="small" className="text-muted-foreground">
            Next orders look like {form.orderPrefix}
            {year}000001{form.orderSuffix}. Earlier orders keep their number.
          </Text>
        </Container>
        <Container className="flex flex-col gap-4">
          <Heading level="h2">Quantity limit</Heading>
          <div className="flex max-w-lg flex-col gap-1">
            <Label htmlFor="max-quantity">Most pieces of one item in a cart</Label>
            <Input
              id="max-quantity"
              type="number"
              min={1}
              max={9999}
              placeholder="No limit"
              value={form.maxQuantity}
              onChange={(event) => set({ maxQuantity: event.target.value })}
            />
          </div>
        </Container>
        {canWrite ? (
          <div className="flex justify-end">
            <Button type="submit" isLoading={save.isPending} disabled={!percents}>
              Save
            </Button>
          </div>
        ) : null}
      </fieldset>
    </form>
  )
}
