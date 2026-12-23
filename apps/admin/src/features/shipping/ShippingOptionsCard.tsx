import { Button, Container, Heading, Hint, Input, Label, Switch, toast } from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"

type Options = { packageWeight: number; sameCountryFirst: boolean }

/** Package weight and the order warehouses are used in, for the whole channel. */
export function ShippingOptionsCard() {
  const { data } = useQuery(rpc.admin.shippingMethods.optionsGet.queryOptions())
  return data ? <OptionsForm key={JSON.stringify(data)} saved={data} /> : null
}

function OptionsForm({ saved }: { saved: Options }) {
  const queryClient = useQueryClient()
  const canWrite = usePermissions().can("settings:write")
  const [weight, setWeight] = useState(String(saved.packageWeight))
  const [sameCountryFirst, setSameCountryFirst] = useState(saved.sameCountryFirst)
  const packageWeight = Number(weight)
  const save = useMutation({
    mutationFn: () => rpc.admin.shippingMethods.optionsUpdate({ packageWeight, sameCountryFirst }),
    onSuccess: () => {
      toast.success("Shipping settings saved")
      void queryClient.invalidateQueries({
        queryKey: rpc.admin.shippingMethods.optionsGet.key(),
      })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    save.mutate()
  }

  return (
    <Container>
      <form onSubmit={submit}>
        <fieldset className="flex flex-col gap-4" disabled={!canWrite || save.isPending}>
          <Heading level="h2">Packing and sending</Heading>
          <div className="flex max-w-lg flex-col gap-1">
            <Label htmlFor="package-weight">Package weight (g)</Label>
            <Input
              id="package-weight"
              type="number"
              min={0}
              max={100000}
              required
              value={weight}
              onChange={(event) => setWeight(event.target.value)}
            />
            <Hint>Box and filling; added to the items when a fee depends on weight.</Hint>
          </div>
          <div className="flex items-center gap-2">
            <Switch
              id="same-country"
              checked={sameCountryFirst}
              onCheckedChange={setSameCountryFirst}
            />
            <Label htmlFor="same-country">
              Send from a warehouse in the buyer's country first, if one has the items
            </Label>
          </div>
          {canWrite ? (
            <Button type="submit" className="w-fit" isLoading={save.isPending}>
              Save
            </Button>
          ) : null}
        </fieldset>
      </form>
    </Container>
  )
}
