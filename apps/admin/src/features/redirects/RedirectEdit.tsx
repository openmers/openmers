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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
} from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { type RedirectListItem, type RedirectStatus, validateRedirect } from "./redirectsForm"

/** Row action: retargets one redirect and/or changes its status code. */
export function RedirectEdit({ redirect }: { redirect: RedirectListItem }) {
  const [open, setOpen] = useState(false)
  const [toPath, setToPath] = useState(redirect.toPath)
  const [status, setStatus] = useState<RedirectStatus>(redirect.status)
  const [error, setError] = useState<string | null>(null)
  const queryClient = useQueryClient()
  const update = useMutation({
    mutationFn: () =>
      rpc.admin.redirects.update({
        fromPath: redirect.fromPath,
        toPath: toPath.trim(),
        status,
      }),
    onSuccess: () => {
      toast.success(m.redirect_updated())
      void queryClient.invalidateQueries({ queryKey: rpc.admin.redirects.key() })
      setOpen(false)
    },
    onError: (failure) => setError(toApiError(failure).message),
  })

  function submit() {
    const found = validateRedirect({ fromPath: redirect.fromPath, toPath, status })
    setError(found)
    if (!found) update.mutate()
  }

  return (
    <>
      <Button
        type="button"
        size="small"
        variant="secondary"
        onClick={() => {
          setToPath(redirect.toPath)
          setStatus(redirect.status)
          setError(null)
          setOpen(true)
        }}
      >
        {m.edit()}
      </Button>
      <FocusModal open={open} onOpenChange={setOpen}>
        <FocusModalContent>
          <FocusModalHeader>
            <FocusModalTitle>{m.edit_redirect()}</FocusModalTitle>
          </FocusModalHeader>
          <FocusModalBody className="flex flex-col gap-3">
            {error ? (
              <Alert id="redirect-edit-error" role="alert" variant="error">
                {error}
              </Alert>
            ) : null}
            <div className="flex flex-col gap-1">
              <Label htmlFor="redirect-edit-target">{m.target()}</Label>
              <Input
                id="redirect-edit-target"
                value={toPath}
                maxLength={500}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? "redirect-edit-error" : undefined}
                onChange={(event) => setToPath(event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="redirect-edit-status">{m.status_code()}</Label>
              <Select
                value={String(status)}
                onValueChange={(value) => setStatus(Number(value) as RedirectStatus)}
              >
                <SelectTrigger
                  id="redirect-edit-status"
                  aria-label={m.status_code()}
                  className="w-24"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="301">301</SelectItem>
                  <SelectItem value="302">302</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </FocusModalBody>
          <FocusModalFooter>
            <FocusModalClose asChild>
              <Button type="button" variant="secondary" disabled={update.isPending}>
                {m.cancel()}
              </Button>
            </FocusModalClose>
            <Button type="button" isLoading={update.isPending} onClick={submit}>
              {m.save()}
            </Button>
          </FocusModalFooter>
        </FocusModalContent>
      </FocusModal>
    </>
  )
}
