import {
  Alert,
  Button,
  FocusModal,
  FocusModalBody,
  FocusModalClose,
  FocusModalContent,
  FocusModalFooter,
  FocusModalHeader,
  FocusModalTitle,
  Hint,
  Input,
  Label,
  Switch,
  Textarea,
  toast,
} from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"

export type EditableManualGroup = {
  id: string
  name: string
  description: string | null
  affectsCommerce: boolean
  taxExempt: boolean
}

/** Edits a manual group's name, description and tax exemption; mount with a `key` per group to reset state. */
export function CustomerManualGroupEdit({
  group,
  canWrite,
  onClose,
}: {
  group: EditableManualGroup | null
  canWrite: boolean
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const [name, setName] = useState(group?.name ?? "")
  const [description, setDescription] = useState(group?.description ?? "")
  const [taxExempt, setTaxExempt] = useState(group?.taxExempt ?? false)
  const [error, setError] = useState<string | null>(null)
  const save = useMutation({
    mutationFn: () =>
      rpc.admin.customers.groups.rename({
        id: group?.id ?? "",
        name: name.trim(),
        description: description.trim() === "" ? null : description.trim(),
        taxExempt,
      }),
    onSuccess: () => {
      toast.success(m.group_updated())
      void queryClient.invalidateQueries({ queryKey: rpc.admin.customers.groups.list.key() })
      onClose()
    },
    onError: (failure) => setError(toApiError(failure).message),
  })

  return (
    <FocusModal open={group !== null} onOpenChange={(open) => !open && onClose()}>
      <FocusModalContent>
        <FocusModalHeader>
          <FocusModalTitle>{m.edit_group()}</FocusModalTitle>
        </FocusModalHeader>
        <FocusModalBody className="flex flex-col gap-3">
          {error ? <Alert variant="error">{error}</Alert> : null}
          <div className="flex flex-col gap-1">
            <Label htmlFor="group-edit-name">{m.name()}</Label>
            <Input
              id="group-edit-name"
              maxLength={100}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="group-edit-description">{m.description()}</Label>
            <Textarea
              id="group-edit-description"
              rows={3}
              maxLength={500}
              placeholder={m.shown_to_admins_only()}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <Switch
                id="group-edit-exempt"
                checked={taxExempt}
                disabled={!group?.affectsCommerce}
                onCheckedChange={setTaxExempt}
              />
              <Label htmlFor="group-edit-exempt">{m.tax_exempt()}</Label>
            </div>
            <Hint>
              {group?.affectsCommerce
                ? m.members_pay_no_tax_at_checkout_a_price()
                : m.only_a_group_created_with_affects_commerce_can()}
            </Hint>
          </div>
        </FocusModalBody>
        <FocusModalFooter>
          <FocusModalClose asChild>
            <Button type="button" variant="secondary" disabled={save.isPending}>
              {m.cancel()}
            </Button>
          </FocusModalClose>
          <Button
            type="button"
            isLoading={save.isPending}
            disabled={!canWrite || name.trim().length === 0}
            onClick={() => save.mutate()}
          >
            {m.save()}
          </Button>
        </FocusModalFooter>
      </FocusModalContent>
    </FocusModal>
  )
}
