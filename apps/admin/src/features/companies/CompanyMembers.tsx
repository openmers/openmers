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
  Heading,
  Hint,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Text,
  toast,
} from "@openmers/ui"
import { Plus, Trash2 } from "@openmers/ui/icons"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import {
  type CompanyMember,
  type CompanyRole,
  companyRoleLabel,
  companyRoles,
} from "./companiesForm"

const nameOf = (member: { firstName: string | null; lastName: string | null; email: string }) =>
  [member.firstName, member.lastName].filter(Boolean).join(" ") || member.email

/** Company membership: search-to-add an existing customer, change role, remove with confirmation. */
export function CompanyMembers({
  companyId,
  members,
  canWrite,
}: {
  companyId: string
  members: CompanyMember[]
  canWrite: boolean
}) {
  const queryClient = useQueryClient()
  const [q, setQ] = useState("")
  const [removing, setRemoving] = useState<CompanyMember | null>(null)
  const search = useQuery({
    ...rpc.admin.customers.list.queryOptions({ input: { q: q.trim(), limit: 5 } }),
    enabled: canWrite && q.trim().length > 0,
  })
  const invalidate = () => {
    void queryClient.invalidateQueries({
      queryKey: rpc.admin.companies.get.key({ input: { id: companyId } }),
    })
  }
  const add = useMutation({
    mutationFn: (customerId: string) =>
      rpc.admin.companies.addMember({ id: companyId, customerId, role: "buyer" }),
    onSuccess: () => {
      toast.success(m.customer_added())
      setQ("")
      invalidate()
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  const setRole = useMutation({
    mutationFn: ({ memberId, role }: { memberId: string; role: CompanyRole }) =>
      rpc.admin.companies.updateMember({ id: companyId, memberId, role }),
    onSuccess: () => {
      toast.success(m.role_updated())
      invalidate()
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  const remove = useMutation({
    mutationFn: (memberId: string) => rpc.admin.companies.removeMember({ id: companyId, memberId }),
    onSuccess: () => {
      toast.success(m.member_removed())
      setRemoving(null)
      invalidate()
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  const memberIds = new Set(members.map((member) => member.customerId))
  const candidates = (search.data?.items ?? []).filter((customer) => !memberIds.has(customer.id))

  return (
    <div className="flex flex-col gap-3">
      <Heading level="h3">{m.members()}</Heading>
      {canWrite ? (
        <div className="flex max-w-xl flex-col gap-2">
          <Label htmlFor="company-member-search">{m.add_a_customer()}</Label>
          <Input
            id="company-member-search"
            type="search"
            placeholder={m.search_email_name_or_phone()}
            value={q}
            onChange={(event) => setQ(event.currentTarget.value)}
          />
          {search.error ? <Alert variant="error">{toApiError(search.error).message}</Alert> : null}
          {candidates.map((customer) => (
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
          {q.trim().length > 0 && !search.isPending && candidates.length === 0 ? (
            <Hint>{m.no_matching_customers()}</Hint>
          ) : null}
        </div>
      ) : null}
      {members.length === 0 ? (
        <Text size="small" className="text-muted-foreground">
          {m.no_members_yet()}
        </Text>
      ) : (
        <ul className="flex flex-col gap-2">
          {members.map((member) => (
            <li key={member.id} className="flex flex-col gap-2 rounded-md border p-2">
              <div className="flex min-w-0 flex-col">
                <Text size="small" weight="plus" className="truncate">
                  {nameOf(member)}
                </Text>
                <Text size="small" className="truncate text-muted-foreground">
                  {member.email}
                </Text>
              </div>
              {canWrite ? (
                <div className="flex items-center justify-between gap-3">
                  <Select
                    size="small"
                    value={member.role}
                    onValueChange={(role) =>
                      setRole.mutate({ memberId: member.id, role: role as CompanyRole })
                    }
                  >
                    <SelectTrigger
                      aria-label={m.role_for({ email: member.email })}
                      className="w-36"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {companyRoles.map((role) => (
                        <SelectItem key={role} value={role}>
                          {companyRoleLabel[role]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    type="button"
                    size="small"
                    variant="danger"
                    onClick={() => setRemoving(member)}
                  >
                    <Trash2 aria-hidden />
                    {m.remove_2()}
                  </Button>
                </div>
              ) : (
                <Text size="small">{companyRoleLabel[member.role]}</Text>
              )}
            </li>
          ))}
        </ul>
      )}
      <FocusModal
        open={removing !== null}
        onOpenChange={(next) => {
          if (!next) setRemoving(null)
        }}
      >
        <FocusModalContent>
          <FocusModalHeader>
            <FocusModalTitle>{m.remove_member()}</FocusModalTitle>
          </FocusModalHeader>
          <FocusModalBody>
            <FocusModalDescription>
              {removing ? m.will_lose_access_to_this_company({ removing: nameOf(removing) }) : ""}
            </FocusModalDescription>
          </FocusModalBody>
          <FocusModalFooter>
            <FocusModalClose asChild>
              <Button type="button" variant="secondary" disabled={remove.isPending}>
                {m.cancel()}
              </Button>
            </FocusModalClose>
            <Button
              type="button"
              variant="danger"
              isLoading={remove.isPending}
              onClick={() => removing && remove.mutate(removing.id)}
            >
              <Trash2 aria-hidden />
              {m.remove_2()}
            </Button>
          </FocusModalFooter>
        </FocusModalContent>
      </FocusModal>
    </div>
  )
}
