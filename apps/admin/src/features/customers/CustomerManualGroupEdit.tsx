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
  Input,
  Label,
  Textarea,
  toast,
} from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"

export type EditableManualGroup = { id: string; name: string; description: string | null }

/** Edits a manual group's name and description; mount with a `key` per group to reset state. */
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
  const [error, setError] = useState<string | null>(null)
  const save = useMutation({
    mutationFn: () =>
      rpc.admin.customers.groups.rename({
        id: group?.id ?? "",
        name: name.trim(),
        description: description.trim() === "" ? null : description.trim(),
      }),
    onSuccess: () => {
      toast.success("Group updated")
      void queryClient.invalidateQueries({ queryKey: rpc.admin.customers.groups.list.key() })
      onClose()
    },
    onError: (failure) => setError(toApiError(failure).message),
  })

  return (
    <FocusModal open={group !== null} onOpenChange={(open) => !open && onClose()}>
      <FocusModalContent>
        <FocusModalHeader>
          <FocusModalTitle>Edit group</FocusModalTitle>
        </FocusModalHeader>
        <FocusModalBody className="flex flex-col gap-3">
          {error ? <Alert variant="error">{error}</Alert> : null}
          <div className="flex flex-col gap-1">
            <Label htmlFor="group-edit-name">Name</Label>
            <Input
              id="group-edit-name"
              maxLength={100}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="group-edit-description">Description</Label>
            <Textarea
              id="group-edit-description"
              rows={3}
              maxLength={500}
              placeholder="Shown to admins only"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </div>
        </FocusModalBody>
        <FocusModalFooter>
          <FocusModalClose asChild>
            <Button type="button" variant="secondary" disabled={save.isPending}>
              Cancel
            </Button>
          </FocusModalClose>
          <Button
            type="button"
            isLoading={save.isPending}
            disabled={!canWrite || name.trim().length === 0}
            onClick={() => save.mutate()}
          >
            Save
          </Button>
        </FocusModalFooter>
      </FocusModalContent>
    </FocusModal>
  )
}
