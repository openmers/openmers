import { Alert, Button, Container, Heading, SkeletonCard, Text } from "@openmers/ui"
import { Pencil } from "@openmers/ui/icons"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { CustomerAddresses } from "./CustomerAddresses"
import { CustomerEditDialog } from "./CustomerEditDialog"
import { CustomerMarketing } from "./CustomerMarketing"

export type Contact = Awaited<ReturnType<typeof rpc.admin.customers.contact>>

/** Name, phone, marketing consent and address book, with corrections for who may write. */
export function CustomerContact({ id, readOnly }: { id: string; readOnly: boolean }) {
  const { can } = usePermissions()
  const [editing, setEditing] = useState(false)
  const queryClient = useQueryClient()
  const query = useQuery({
    ...rpc.admin.customers.contact.queryOptions({ input: { id } }),
    enabled: can("customers:read_pii"),
  })
  if (!can("customers:read_pii")) return null
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <SkeletonCard className="h-32" />

  const contact = query.data
  const canWrite = can("customers:write") && !readOnly
  const saved = () =>
    Promise.all([
      queryClient.invalidateQueries({
        queryKey: rpc.admin.customers.contact.key({ input: { id } }),
      }),
      queryClient.invalidateQueries({ queryKey: rpc.admin.customers.get.key({ input: { id } }) }),
    ])

  return (
    <>
      <Container className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <Heading level="h3">{m.contact()}</Heading>
          {canWrite ? (
            <Button size="small" variant="secondary" onClick={() => setEditing(true)}>
              <Pencil aria-hidden />
              {m.edit()}
            </Button>
          ) : null}
        </div>
        <Text size="small">
          {[contact.firstName, contact.lastName].filter(Boolean).join(" ") || m.no_name()}
        </Text>
        <Text size="small" className="break-all">
          {contact.email}
        </Text>
        <Text size="small">{contact.phone ?? m.no_phone()}</Text>
        <CustomerMarketing id={id} contact={contact} canWrite={canWrite} onSaved={saved} />
      </Container>
      <CustomerAddresses id={id} contact={contact} canWrite={canWrite} onSaved={saved} />
      {editing ? (
        <CustomerEditDialog
          id={id}
          contact={contact}
          onClose={() => setEditing(false)}
          onSaved={saved}
        />
      ) : null}
    </>
  )
}
