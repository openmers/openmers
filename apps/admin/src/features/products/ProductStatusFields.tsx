import { Hint, Input, Label } from "@openmers/ui"
import type { ReactNode } from "react"
import type { ProductFormValues } from "./productFormState"

/** Status, and for a draft the time it goes live by itself. */
export function ProductStatusFields({
  values,
  onChange,
  children,
}: {
  values: ProductFormValues
  onChange: (values: ProductFormValues) => void
  children: ReactNode
}) {
  return (
    <>
      {children}
      {values.status === "draft" ? (
        <div className="flex flex-col gap-1">
          <Label htmlFor="publishAt">Publish at</Label>
          <Input
            id="publishAt"
            type="datetime-local"
            value={values.publishAt}
            onChange={(event) => onChange({ ...values, publishAt: event.target.value })}
          />
          <Hint>
            Your local time. The draft becomes active by itself; leave empty to publish by hand.
          </Hint>
        </div>
      ) : null}
    </>
  )
}
