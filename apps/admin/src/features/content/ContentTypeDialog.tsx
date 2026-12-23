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
  toast,
} from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { type FormEvent, useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import type { ContentType } from "./types"

type Props = { type?: ContentType; onClose: () => void }

/** Creates a content type and opens it, or renames one. */
export function ContentTypeDialog({ open, ...props }: Props & { open: boolean }) {
  return (
    <FocusModal open={open} onOpenChange={(next) => !next && props.onClose()}>
      {open ? <Form {...props} /> : null}
    </FocusModal>
  )
}

function Form({ type, onClose }: Props) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [name, setName] = useState(type?.name ?? "")
  const save = useMutation({
    mutationFn: () =>
      type
        ? rpc.admin.contentTypes.update({ id: type.id, name })
        : rpc.admin.contentTypes.create({ name }),
    onSuccess: ({ item }) => {
      toast.success(type ? "Content type saved" : "Content type created")
      void queryClient.invalidateQueries({ queryKey: rpc.admin.contentTypes.key() })
      onClose()
      if (!type) void navigate({ to: "/content/$typeId", params: { typeId: item.id } })
    },
  })
  function submit(event: FormEvent) {
    event.preventDefault()
    save.mutate()
  }
  return (
    <FocusModalContent>
      <form onSubmit={submit}>
        <FocusModalHeader>
          <FocusModalTitle>{type ? "Rename content type" : "New content type"}</FocusModalTitle>
        </FocusModalHeader>
        <FocusModalBody className="flex flex-col gap-3">
          {save.error ? <Alert variant="error">{toApiError(save.error).message}</Alert> : null}
          <div className="flex flex-col gap-1">
            <Label htmlFor="content-type-name">Name</Label>
            <Input
              id="content-type-name"
              value={name}
              maxLength={200}
              placeholder="Size chart"
              onChange={(event) => setName(event.target.value)}
            />
          </div>
        </FocusModalBody>
        <FocusModalFooter>
          <FocusModalClose asChild>
            <Button type="button" variant="secondary" disabled={save.isPending}>
              Cancel
            </Button>
          </FocusModalClose>
          <Button type="submit" isLoading={save.isPending} disabled={name.trim() === ""}>
            Save
          </Button>
        </FocusModalFooter>
      </form>
    </FocusModalContent>
  )
}
