import { Alert, Button, Hint, Input, Text } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"

export type PickedCustomer = { id: string; email: string }

const SEARCH_LIMIT = 8

/** Customer search for the manual order form: one pick, by name or e-mail, in this channel. */
export function OrderCustomerPicker({
  id,
  value,
  disabled,
  onChange,
}: {
  id?: string
  value: PickedCustomer | null
  disabled: boolean
  onChange: (next: PickedCustomer | null) => void
}) {
  const [q, setQ] = useState("")
  const query = useQuery({
    ...rpc.admin.customers.list.queryOptions({
      input: { limit: SEARCH_LIMIT, q: q.trim() || undefined, state: "active" },
    }),
    enabled: value === null && q.trim().length > 0,
  })
  if (value) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-lg border p-3">
        <Text size="small">{value.email}</Text>
        <Button
          type="button"
          size="small"
          variant="secondary"
          disabled={disabled}
          onClick={() => onChange(null)}
        >
          {m.change()}
        </Button>
      </div>
    )
  }
  const results = query.data?.items ?? []
  return (
    <div className="flex flex-col gap-2 rounded-lg border p-3">
      <Input
        id={id}
        type="search"
        size="small"
        value={q}
        placeholder={m.search_customer_by_name_or_email()}
        aria-label={m.search_customers()}
        disabled={disabled}
        onChange={(event) => setQ(event.currentTarget.value)}
      />
      {results.map((row) => (
        <Button
          key={row.id}
          type="button"
          size="small"
          variant="secondary"
          className="justify-start"
          disabled={disabled}
          onClick={() => {
            onChange({ id: row.id, email: row.email })
            setQ("")
          }}
        >
          {[row.firstName, row.lastName].filter(Boolean).join(" ") || row.email} · {row.email}
        </Button>
      ))}
      {q.trim().length > 0 && query.error ? (
        <Alert variant="error">{toApiError(query.error).message}</Alert>
      ) : null}
      {q.trim().length > 0 && !query.error && !query.isPending && results.length === 0 ? (
        <Hint>{m.no_matching_customers()}</Hint>
      ) : null}
    </div>
  )
}
