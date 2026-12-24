import {
  Alert,
  Button,
  FocusModal,
  FocusModalBody,
  FocusModalClose,
  FocusModalContent,
  FocusModalDescription,
  FocusModalFooter,
  FocusModalHeader,
  FocusModalTitle,
  Input,
  Text,
  toast,
} from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { customerWriteMessage, toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"

const BLOCKERS: Record<string, string> = {
  ADDRESS_LIMIT_EXCEEDED: m.blocker_addresses(),
  OPEN_RESERVATION: m.blocker_open_payment(),
}
const COUNT_LABELS: Record<string, string> = {
  orders: "orders",
  carts: "carts",
  addresses: "addresses",
  groupMemberships: m.group_memberships(),
  tags: "tags",
  notes: "notes",
  consents: "consents",
  channelLinks: m.channel_links(),
}

/** Irreversible merge of this customer (the source) into a kept customer found by search. */
export function MergeCustomerAction({ id }: { id: string }) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState("")
  const [keepId, setKeepId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const queryClient = useQueryClient()
  const { can } = usePermissions()
  const preview = useQuery({
    ...rpc.admin.customers.mergePreview.queryOptions({
      input: { keepId: keepId ?? "", mergeId: id },
    }),
    enabled: open && keepId !== null,
    retry: false,
  })
  const search = useQuery({
    ...rpc.admin.customers.list.queryOptions({
      input: { limit: 5, q: draft.trim(), state: "active" },
    }),
    enabled: open && draft.trim().length >= 2,
  })
  const candidates = (search.data?.items ?? []).filter((customer) => customer.id !== id)
  const merge = useMutation({
    mutationFn: (target: string) => rpc.admin.customers.merge({ keepId: target, mergeId: id }),
    onSuccess: () => {
      toast.success(m.customers_merged())
      // Close first and drop the kept id so the preview is not refetched for a merged pair (409).
      setOpen(false)
      setKeepId(null)
      void queryClient.invalidateQueries({ queryKey: rpc.admin.customers.key() })
    },
    onError: (failure) => setError(customerWriteMessage(failure)),
  })

  if (!can("customers:write")) return null

  const report = keepId !== null ? preview.data : undefined
  const counts = report
    ? Object.entries(report.counts).map(([key, n]) => `${COUNT_LABELS[key] ?? key}: ${n}`)
    : []

  return (
    <>
      <Button
        type="button"
        size="small"
        variant="secondary"
        onClick={() => {
          setDraft("")
          setKeepId(null)
          setError(null)
          setOpen(true)
        }}
      >
        {m.merge_into_another_customer()}
      </Button>
      <FocusModal open={open} onOpenChange={setOpen}>
        <FocusModalContent>
          <FocusModalHeader>
            <FocusModalTitle>{m.merge_into_another_customer()}</FocusModalTitle>
          </FocusModalHeader>
          <FocusModalBody className="flex flex-col gap-3">
            <FocusModalDescription>
              {m.orders_carts_addresses_notes_consents_tags_and_groups()}
            </FocusModalDescription>
            <Input
              type="search"
              maxLength={100}
              aria-label={m.search_the_kept_customer()}
              placeholder={m.search_by_name_email_or_phone()}
              value={draft}
              onChange={(event) => {
                setDraft(event.target.value)
                setKeepId(null)
                setError(null)
              }}
            />
            {keepId === null && candidates.length > 0 ? (
              <ul className="flex flex-col gap-1">
                {candidates.map((customer) => (
                  <li key={customer.id}>
                    <Button
                      type="button"
                      size="small"
                      variant="secondary"
                      onClick={() => setKeepId(customer.id)}
                    >
                      {customer.email}
                    </Button>
                  </li>
                ))}
              </ul>
            ) : null}
            {preview.error && keepId !== null ? (
              <Alert variant="error">{toApiError(preview.error).message}</Alert>
            ) : null}
            {report ? (
              <div className="flex flex-col gap-1">
                <Text size="small">{m.keep({ email: report.keep.email })}</Text>
                <Text size="small">{m.moves({ counts: counts.join(", ") })}</Text>
                {report.conflicts.duplicateTags.length > 0 ? (
                  <Text size="small">
                    {m.duplicate_tags({ duplicateTags: report.conflicts.duplicateTags.join(", ") })}
                  </Text>
                ) : null}
                <Text size="small">
                  {m.addresses_after_merge({
                    addressesAfterMerge: report.conflicts.addressesAfterMerge,
                  })}
                </Text>
                {report.conflicts.hiddenChannelOrders > 0 ? (
                  <Text size="small">
                    {m.orders_in_other_channels({
                      hiddenChannelOrders: report.conflicts.hiddenChannelOrders,
                    })}
                  </Text>
                ) : null}
                {report.blockers.length > 0 ? (
                  <Alert variant="error">
                    {m.blocked({
                      blockers: report.blockers.map((code) => BLOCKERS[code] ?? code).join(", "),
                    })}
                  </Alert>
                ) : null}
              </div>
            ) : null}
            {error ? <Alert variant="error">{error}</Alert> : null}
          </FocusModalBody>
          <FocusModalFooter>
            <FocusModalClose asChild>
              <Button type="button" variant="secondary" disabled={merge.isPending}>
                {m.cancel()}
              </Button>
            </FocusModalClose>
            <Button
              type="button"
              variant="danger"
              disabled={!report?.canMerge}
              isLoading={merge.isPending}
              onClick={() => keepId && merge.mutate(keepId)}
            >
              {m.merge_customers()}
            </Button>
          </FocusModalFooter>
        </FocusModalContent>
      </FocusModal>
    </>
  )
}
