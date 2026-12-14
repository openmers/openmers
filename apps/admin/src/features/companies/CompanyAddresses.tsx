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
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { CompanyAddressDialog } from "./CompanyAddressDialog"
import { type CompanyAddress, companyAddressTypeLabel } from "./companyAddressesForm"

const addressText = (address: CompanyAddress) =>
  [address.addressLine1, address.addressLine2, address.city].filter(Boolean).join(", ")

const nameOf = (address: CompanyAddress) => address.label ?? address.contactName ?? "Address"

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
      toast.success("Address removed")
      setRemoving(null)
      invalidate()
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <Heading level="h3">Addresses</Heading>
        {canWrite ? (
          <Button
            type="button"
            size="small"
            variant="secondary"
            className="ml-auto"
            onClick={() => setEditing("new")}
          >
            Add address
          </Button>
        ) : null}
      </div>
      {addresses.length === 0 ? (
        <Text size="small" className="text-muted-foreground">
          No addresses yet.
        </Text>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell>Type</TableHeaderCell>
              <TableHeaderCell>Label</TableHeaderCell>
              <TableHeaderCell>Address</TableHeaderCell>
              <TableHeaderCell>Country</TableHeaderCell>
              <TableHeaderCell className="text-right">Actions</TableHeaderCell>
            </TableRow>
          </TableHeader>
          <TableBody>
            {addresses.map((address) => (
              <TableRow key={address.id}>
                <TableCell>{companyAddressTypeLabel[address.type]}</TableCell>
                <TableCell>{nameOf(address)}</TableCell>
                <TableCell>{addressText(address)}</TableCell>
                <TableCell>{address.country}</TableCell>
                <TableCell className="text-right">
                  {canWrite ? (
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        size="small"
                        variant="secondary"
                        onClick={() => setEditing(address)}
                      >
                        Edit
                      </Button>
                      <Button
                        type="button"
                        size="small"
                        variant="danger"
                        onClick={() => setRemoving(address)}
                      >
                        Remove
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
            <FocusModalTitle>Remove address</FocusModalTitle>
          </FocusModalHeader>
          <FocusModalBody>
            <FocusModalDescription>
              {removing ? `${nameOf(removing)} will be deleted from this company.` : ""}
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
