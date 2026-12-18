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
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Text,
  toast,
} from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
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
      toast.success("Customer added")
      setQ("")
      invalidate()
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  const setRole = useMutation({
    mutationFn: ({ memberId, role }: { memberId: string; role: CompanyRole }) =>
      rpc.admin.companies.updateMember({ id: companyId, memberId, role }),
    onSuccess: () => {
      toast.success("Role updated")
      invalidate()
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  const remove = useMutation({
    mutationFn: (memberId: string) => rpc.admin.companies.removeMember({ id: companyId, memberId }),
    onSuccess: () => {
      toast.success("Member removed")
      setRemoving(null)
      invalidate()
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  const memberIds = new Set(members.map((member) => member.customerId))
  const candidates = (search.data?.items ?? []).filter((customer) => !memberIds.has(customer.id))

  return (
    <div className="flex flex-col gap-3">
      <Heading level="h3">Members</Heading>
      {canWrite ? (
        <div className="flex max-w-xl flex-col gap-2">
          <Label htmlFor="company-member-search">Add a customer</Label>
          <Input
            id="company-member-search"
            type="search"
            placeholder="Search email, name or phone"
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
                Add
              </Button>
            </div>
          ))}
          {q.trim().length > 0 && !search.isPending && candidates.length === 0 ? (
            <Hint>No matching customers.</Hint>
          ) : null}
        </div>
      ) : null}
      {members.length === 0 ? (
        <Text size="small" className="text-muted-foreground">
          No members yet.
        </Text>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell>Customer</TableHeaderCell>
              <TableHeaderCell>Email</TableHeaderCell>
              <TableHeaderCell>Role</TableHeaderCell>
              <TableHeaderCell className="text-right">Actions</TableHeaderCell>
            </TableRow>
          </TableHeader>
          <TableBody>
            {members.map((member) => (
              <TableRow key={member.id}>
                <TableCell>{nameOf(member)}</TableCell>
                <TableCell>{member.email}</TableCell>
                <TableCell>
                  {canWrite ? (
                    <Select
                      size="small"
                      value={member.role}
                      onValueChange={(role) =>
                        setRole.mutate({ memberId: member.id, role: role as CompanyRole })
                      }
                    >
                      <SelectTrigger aria-label={`Role for ${member.email}`} className="w-36">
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
                  ) : (
                    companyRoleLabel[member.role]
                  )}
                </TableCell>
                <TableCell className="text-right">
                  {canWrite ? (
                    <Button
                      type="button"
                      size="small"
                      variant="danger"
                      onClick={() => setRemoving(member)}
                    >
                      Remove
                    </Button>
                  ) : null}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <FocusModal
        open={removing !== null}
        onOpenChange={(next) => {
          if (!next) setRemoving(null)
        }}
      >
        <FocusModalContent>
          <FocusModalHeader>
            <FocusModalTitle>Remove member</FocusModalTitle>
          </FocusModalHeader>
          <FocusModalBody>
            <FocusModalDescription>
              {removing ? `${nameOf(removing)} will lose access to this company.` : ""}
            </FocusModalDescription>
          </FocusModalBody>
          <FocusModalFooter>
            <FocusModalClose asChild>
              <Button type="button" variant="secondary" disabled={remove.isPending}>
                Cancel
              </Button>
            </FocusModalClose>
            <Button
              type="button"
              variant="danger"
              isLoading={remove.isPending}
              onClick={() => removing && remove.mutate(removing.id)}
            >
              Remove
            </Button>
          </FocusModalFooter>
        </FocusModalContent>
      </FocusModal>
    </div>
  )
}
