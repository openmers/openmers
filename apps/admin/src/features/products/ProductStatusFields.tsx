import { DateProperty, StatusProperty } from "../../components/PropertyFields"
import { m } from "../../paraglide/messages.js"
import { type ProductFormValues, statusColor, statusLabel } from "./productFormState"

const STATUSES = (["active", "draft", "archived"] as const).map((value) => ({
  value,
  label: statusLabel[value],
  color: statusColor[value],
}))

/** Status, and for a draft the time it goes live by itself. */
export function ProductStatusFields({
  values,
  onChange,
}: {
  values: ProductFormValues
  onChange: (values: ProductFormValues) => void
}) {
  return (
    <>
      <StatusProperty
        value={values.status}
        options={STATUSES}
        onChange={(status) => onChange({ ...values, status })}
      />
      {values.status === "draft" ? (
        <DateProperty
          id="publishAt"
          label={m.publish_at()}
          value={values.publishAt}
          hint={m.your_local_time_the_draft_becomes_active_by()}
          onChange={(publishAt) => onChange({ ...values, publishAt })}
        />
      ) : null}
    </>
  )
}
