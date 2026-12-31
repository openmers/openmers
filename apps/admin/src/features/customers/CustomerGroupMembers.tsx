import {
  Alert,
  Badge,
  Button,
  FocusModal,
  FocusModalBody,
  FocusModalClose,
  FocusModalContent,
  FocusModalFooter,
  FocusModalHeader,
  FocusModalTitle,
  Input,
  Label,
  SkeletonCard,
  Text,
  toast,
} from "@openmers/ui"
import { Plus, Trash2 } from "@openmers/ui/icons"
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { statusLabel } from "../../lib/statusLabel"
import { m } from "../../paraglide/messages.js"

type Group = { id: string; name: string }
type Member = {
  id: string
  email: string
  firstName: string | null
  lastName: string | null
  phone: string | null
  state: string
  createdAt: number
}
const nameOf = (customer: { firstName: string | null; lastName: string | null }) =>
  [customer.firstName, customer.lastName].filter(Boolean).join(" ") || "-"

/** Members of one manual group, with search-to-add and remove; the API applies channel and record scope. */
export function CustomerGroupMembers({
  group,
  open,
  canWrite,
  onClose,
}: {
  group: Group | null
  open: boolean
  canWrite: boolean
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const [q, setQ] = useState("")
  const id = group?.id ?? ""
  const members = useInfiniteQuery({
    ...rpc.admin.customers.groups.members.list.infiniteOptions({
      input: (cursor: string | undefined) => ({ id, cursor, limit: 20 }),
      initialPageParam: undefined as string | undefined,
      getNextPageParam: (last) => last.nextCursor ?? undefined,
    }),
    enabled: open && group !== null,
  })
  const search = useQuery({
    ...rpc.admin.customers.list.queryOptions({ input: { q: q.trim(), limit: 5 } }),
    enabled: open && q.trim().length > 0,
  })
  const invalidate = () => {
    void queryClient.invalidateQueries({
      queryKey: rpc.admin.customers.groups.members.list.key(),
    })
    void queryClient.invalidateQueries({ queryKey: rpc.admin.customers.groups.list.key() })
  }
  const add = useMutation({
    mutationFn: (customerId: string) => rpc.admin.customers.groups.members.add({ id, customerId }),
    onSuccess: (result) => {
      toast.success(result.changed ? m.customer_added() : m.already_a_member())
      setQ("")
      invalidate()
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  const remove = useMutation({
    mutationFn: (customerId: string) =>
      rpc.admin.customers.groups.members.remove({ id, customerId }),
    onSuccess: () => {
      toast.success(m.customer_removed())
      invalidate()
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  const items: Member[] = members.data?.pages.flatMap((page) => page.items) ?? []
  const memberIds = new Set(items.map((member) => member.id))
  const searchResults = search.data?.items.filter((customer) => !memberIds.has(customer.id)) ?? []
  const searchEmpty = q.trim().length > 0 && search.isSuccess && searchResults.length === 0

  return (
    <FocusModal open={open} onOpenChange={(next) => !next && onClose()}>
      <FocusModalContent>
        <FocusModalHeader>
          <FocusModalTitle>{m.members_2({ name: group?.name ?? m.group() })}</FocusModalTitle>
        </FocusModalHeader>
        <FocusModalBody>
          {canWrite ? (
            <div className="mb-4 flex flex-col gap-2">
              <Label htmlFor="member-search">{m.add_a_customer()}</Label>
              <Input
                id="member-search"
                type="search"
                placeholder={m.search_email_name_or_phone()}
                value={q}
                onChange={(event) => setQ(event.target.value)}
              />
              {search.error ? (
                <Alert variant="error">{toApiError(search.error).message}</Alert>
              ) : searchEmpty ? (
                <Text size="small" className="text-muted-foreground">
                  {m.no_matching_customers()}
                </Text>
              ) : null}
              {searchResults.map((customer) => (
                <div
                  key={customer.id}
                  className="flex items-center justify-between gap-3 rounded-md border p-2"
                >
                  <div className="flex min-w-0 flex-col">
                    <Text size="small" weight="plus" className="truncate">
                      {customer.email}
                    </Text>
                    <Text size="small" className="truncate text-muted-foreground">
                      {nameOf(customer)}
                    </Text>
                  </div>
                  <Button
                    type="button"
                    size="small"
                    variant="secondary"
                    isLoading={add.isPending && add.variables === customer.id}
                    onClick={() => add.mutate(customer.id)}
                  >
                    <Plus aria-hidden />
                    {m.add_2()}
                  </Button>
                </div>
              ))}
            </div>
          ) : null}
          {members.error ? (
            <Alert variant="error">{toApiError(members.error).message}</Alert>
          ) : !members.data ? (
            <SkeletonCard className="h-24" />
          ) : items.length === 0 ? (
            <Text size="small" className="text-muted-foreground">
              {m.no_members_visible_in_this_view()}
            </Text>
          ) : (
            <ul className="flex flex-col gap-2">
              {items.map((member) => (
                <li
                  key={member.id}
                  className="flex items-center justify-between gap-3 rounded-md border p-2"
                >
                  <div className="flex min-w-0 flex-col">
                    <Text size="small" weight="plus" className="truncate">
                      {member.email}
                    </Text>
                    <Text size="small" className="truncate text-muted-foreground">
                      {nameOf(member)}
                    </Text>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge>{statusLabel(member.state)}</Badge>
                    {canWrite ? (
                      <Button
                        type="button"
                        size="small"
                        variant="danger"
                        isLoading={remove.isPending && remove.variables === member.id}
                        onClick={() => remove.mutate(member.id)}
                      >
                        <Trash2 aria-hidden />
                        {m.remove_2()}
                      </Button>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {members.hasNextPage ? (
            <Button
              type="button"
              size="small"
              variant="secondary"
              className="mt-3"
              isLoading={members.isFetchingNextPage}
              onClick={() => members.fetchNextPage()}
            >
              {m.load_more()}
            </Button>
          ) : null}
        </FocusModalBody>
        <FocusModalFooter>
          <FocusModalClose asChild>
            <Button type="button" variant="secondary">
              {m.close()}
            </Button>
          </FocusModalClose>
        </FocusModalFooter>
      </FocusModalContent>
    </FocusModal>
  )
}
