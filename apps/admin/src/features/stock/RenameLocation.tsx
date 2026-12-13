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
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"

/** Row action: renames one warehouse by its public id. */
export function RenameLocation({ location }: { location: { publicId: string; name: string } }) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState(location.name)
  const [error, setError] = useState<string | null>(null)
  const queryClient = useQueryClient()
  const rename = useMutation({
    mutationFn: () => rpc.admin.stock.locations.rename({ publicId: location.publicId, name }),
    onSuccess: () => {
      toast.success("Location renamed")
      void queryClient.invalidateQueries({ queryKey: rpc.admin.stock.locations.key() })
      setOpen(false)
    },
    onError: (failure) => setError(toApiError(failure).message),
  })

  return (
    <>
      <Button
        type="button"
        size="small"
        variant="secondary"
        onClick={() => {
          setName(location.name)
          setError(null)
          setOpen(true)
        }}
      >
        Rename
      </Button>
      <FocusModal open={open} onOpenChange={setOpen}>
        <FocusModalContent>
          <FocusModalHeader>
            <FocusModalTitle>Rename location</FocusModalTitle>
          </FocusModalHeader>
          <FocusModalBody>
            {error ? (
              <Alert variant="error" className="mb-3">
                {error}
              </Alert>
            ) : null}
            <div className="flex flex-col gap-1">
              <Label htmlFor="location-rename">Name</Label>
              <Input
                id="location-rename"
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </div>
          </FocusModalBody>
          <FocusModalFooter>
            <FocusModalClose asChild>
              <Button type="button" variant="secondary" disabled={rename.isPending}>
                Cancel
              </Button>
            </FocusModalClose>
            <Button
              type="button"
              isLoading={rename.isPending}
              disabled={name.trim().length === 0}
              onClick={() => rename.mutate()}
            >
              Save
            </Button>
          </FocusModalFooter>
        </FocusModalContent>
      </FocusModal>
    </>
  )
}
