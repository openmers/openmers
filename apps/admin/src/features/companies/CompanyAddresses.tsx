import {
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
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Text,
  toast,
} from "@openmers/ui"
import { Pencil, Plus, Trash2 } from "@openmers/ui/icons"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { CompanyAddressDialog } from "./CompanyAddressDialog"
import { type CompanyAddress, companyAddressTypeLabel } from "./companyAddressesForm"

const addressText = (address: CompanyAddress) =>
  [address.addressLine1, address.addressLine2, address.city].filter(Boolean).join(", ")

const nameOf = (address: CompanyAddress) => address.label ?? address.contactName ?? m.address()

/** Company address book: list from query data, add/edit dialog, remove with confirmation. */
export function CompanyAddresses({
  companyId,
  addresses,
  canWrite,
}: {
  companyId: string
  addresses: CompanyAddress[]
  canWrite: boolean
}) {
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState<CompanyAddress | "new" | null>(null)
  const [removing, setRemoving] = useState<CompanyAddress | null>(null)
  const invalidate = () => {
    void queryClient.invalidateQueries({
      queryKey: rpc.admin.companies.get.key({ input: { id: companyId } }),
    })
  }
  const remove = useMutation({
    mutationFn: (addressId: string) =>
      rpc.admin.companies.removeAddress({ id: companyId, addressId }),
    onSuccess: () => {
      toast.success(m.address_removed())
      setRemoving(null)
      invalidate()
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <Heading level="h3">{m.addresses()}</Heading>
        {canWrite ? (
          <Button
            type="button"
            size="small"
            variant="secondary"
            className="ms-auto"
            onClick={() => setEditing("new")}
          >
            <Plus aria-hidden />
            {m.add_address()}
          </Button>
        ) : null}
      </div>
      {addresses.length === 0 ? (
        <Text size="small" className="text-muted-foreground">
          {m.no_addresses_yet()}
        </Text>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell>{m.type()}</TableHeaderCell>
              <TableHeaderCell>{m.label()}</TableHeaderCell>
              <TableHeaderCell>{m.address()}</TableHeaderCell>
              <TableHeaderCell>{m.country()}</TableHeaderCell>
              <TableHeaderCell className="text-end">{m.actions()}</TableHeaderCell>
            </TableRow>
          </TableHeader>
          <TableBody>
            {addresses.map((address) => (
              <TableRow key={address.id}>
                <TableCell>{companyAddressTypeLabel[address.type]}</TableCell>
                <TableCell>{nameOf(address)}</TableCell>
                <TableCell>{addressText(address)}</TableCell>
                <TableCell>{address.country}</TableCell>
                <TableCell className="text-end">
                  {canWrite ? (
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        size="small"
                        variant="secondary"
                        onClick={() => setEditing(address)}
                      >
                        <Pencil aria-hidden />
                        {m.edit()}
                      </Button>
                      <Button
                        type="button"
                        size="small"
                        variant="danger"
                        onClick={() => setRemoving(address)}
                      >
                        <Trash2 aria-hidden />
                        {m.remove_2()}
                      </Button>
                    </div>
                  ) : null}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <CompanyAddressDialog
        companyId={companyId}
        address={editing}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null)
          invalidate()
        }}
      />
      <FocusModal
        open={removing !== null}
        onOpenChange={(next) => {
          if (!next) setRemoving(null)
        }}
      >
        <FocusModalContent>
          <FocusModalHeader>
            <FocusModalTitle>{m.remove_address()}</FocusModalTitle>
          </FocusModalHeader>
          <FocusModalBody>
            <FocusModalDescription>
              {removing ? m.will_be_deleted_from_this_company({ removing: nameOf(removing) }) : ""}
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
