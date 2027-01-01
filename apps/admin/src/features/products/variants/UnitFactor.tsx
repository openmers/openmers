import { Alert, Button, Input, Label, toast } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import type { FormEvent } from "react"
import { rpc } from "../../../lib/api"
import { toApiError } from "../../../lib/apiError"
import { m } from "../../../paraglide/messages.js"
import { Tool } from "./Section"

const IN_USE = m.this_variant_has_an_open_reservation_or_order()

/** Changes a variant's bundle factor; the server refuses while the variant has open reservations or orders. */
export function UnitFactor({ variantId, onClose }: { variantId: string; onClose: () => void }) {
  const queryClient = useQueryClient()
  const change = useMutation({
    mutationFn: (unitFactor: number) =>
      rpc.admin.products.variants.changeUnitFactor({ variantId, unitFactor }),
    onSuccess: () => {
      toast.success(m.unit_factor_changed())
      onClose()
      void queryClient.invalidateQueries({ queryKey: rpc.admin.products.key() })
    },
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    change.mutate(Number(new FormData(event.currentTarget).get("unitFactor")))
  }

  // `toApiError` hides server text; `CONFLICT` here always means the variant is still in use.
  const error = change.error
    ? toApiError(change.error).code === "CONFLICT"
      ? IN_USE
      : toApiError(change.error).message
    : null
  const inputId = `unit-factor-${variantId}`
  return (
    <Tool title={m.change_unit_factor()} hint={m.stock_units_one_sale_of_this_variant_uses()}>
      <form className="flex flex-col gap-3" onSubmit={submit}>
        {error ? (
          <Alert variant="error" role="alert">
            {error}
          </Alert>
        ) : null}
        <div className="flex max-w-44 flex-col gap-1">
          <Label htmlFor={inputId}>{m.unit_factor()}</Label>
          <Input id={inputId} name="unitFactor" type="number" min={1} step={1} required />
        </div>
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            size="small"
            variant="secondary"
            disabled={change.isPending}
            onClick={onClose}
          >
            {m.cancel()}
          </Button>
          <Button type="submit" size="small" isLoading={change.isPending}>
            {m.change()}
          </Button>
        </div>
      </form>
    </Tool>
  )
}
