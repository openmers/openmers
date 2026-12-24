import { Container, Heading, Switch, Text, toast } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { customerWriteMessage } from "../../lib/apiError"
import { formatDate } from "../../lib/format"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"

/**
 * Erasure status: the customer's pending deletion request (anonymized 10 days after it unless held)
 * and the legal hold switch. The API enforces `customers:write`; without it the switch is read-only.
 */
export function CustomerErasure({
  id,
  deletionRequestedAt,
  legalHold,
  readOnly = false,
}: {
  id: string
  deletionRequestedAt: number | null
  legalHold: boolean
  readOnly?: boolean
}) {
  const queryClient = useQueryClient()
  const { can } = usePermissions()

  const mutation = useMutation({
    mutationFn: (on: boolean) => rpc.admin.customers.setLegalHold({ id, on }),
    onSuccess: (_, on) => {
      toast.success(on ? m.legal_hold_set() : m.legal_hold_cleared())
      void queryClient.invalidateQueries({
        queryKey: rpc.admin.customers.get.key({ input: { id } }),
      })
    },
    onError: (failure) => toast.error(customerWriteMessage(failure)),
  })

  return (
    <Container className="flex flex-col gap-2">
      <Heading level="h3">{m.data_deletion()}</Heading>
      <Text size="small">
        {deletionRequestedAt === null
          ? m.no_deletion_request()
          : m.deletion_requested_on({
              deletionRequestedAt: formatDate(deletionRequestedAt),
              detail: legalHold
                ? m.on_hold_data_is_kept_until_the_hold()
                : m.personal_data_is_erased_10_days_after_the(),
            })}
      </Text>
      <div className="flex items-center gap-2">
        <Switch
          aria-label={m.legal_hold()}
          checked={legalHold}
          disabled={!can("customers:write") || readOnly || mutation.isPending}
          onCheckedChange={(on) => mutation.mutate(on)}
        />
        <Text size="small">{m.legal_hold_blocks_erasure()}</Text>
      </div>
    </Container>
  )
}
