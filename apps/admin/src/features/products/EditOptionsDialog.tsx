import {
  Alert,
  Button,
  Checkbox,
  FocusModal,
  FocusModalBody,
  FocusModalClose,
  FocusModalContent,
  FocusModalDescription,
  FocusModalFooter,
  FocusModalHeader,
  FocusModalTitle,
  Label,
  toast,
} from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { rpc } from "../../lib/api"
import { ProductOptionsFields } from "./ProductOptionsFields"
import type { ProductDetail } from "./productFormState"
import { optionsProblem, toOptionRows, toOptions } from "./productOptionsForm"
import { variantErrorMessage } from "./variantFormState"

/** Adds, renames or removes the options of an existing product, with the variants they call for. */
export function EditOptionsDialog({
  product,
}: {
  product: Pick<ProductDetail, "publicId" | "version" | "options">
}) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [rows, setRows] = useState(() => toOptionRows(product.options))
  const [createMissing, setCreateMissing] = useState(true)
  const [problem, setProblem] = useState<string | null>(null)
  const save = useMutation({
    mutationFn: (options: ReturnType<typeof toOptions>) =>
      rpc.admin.products.setOptions({
        publicId: product.publicId,
        version: product.version,
        options,
        createMissing,
      }),
    onSuccess: ({ created }) => {
      toast.success(created > 0 ? `Options saved, ${created} variants added` : "Options saved")
      setOpen(false)
    },
    onError: (error) => setProblem(variantErrorMessage(error)),
    // Also after a failure: some of the new variants may exist by then.
    onSettled: () => queryClient.invalidateQueries({ queryKey: rpc.admin.products.key() }),
  })

  function show(next: boolean) {
    setRows(toOptionRows(product.options))
    setProblem(null)
    setOpen(next)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const options = toOptions(rows, product.options)
    const found = optionsProblem(options)
    setProblem(found)
    if (!found) save.mutate(options)
  }

  return (
    <>
      <Button size="small" variant="secondary" onClick={() => show(true)}>
        Edit options
      </Button>
      <FocusModal open={open} onOpenChange={show}>
        <FocusModalContent>
          <form onSubmit={submit}>
            <FocusModalHeader>
              <FocusModalTitle>Options</FocusModalTitle>
            </FocusModalHeader>
            <FocusModalBody className="flex flex-col gap-4">
              <FocusModalDescription>
                Existing variants get the first value of a new option. A value can be removed once
                no variant uses it.
              </FocusModalDescription>
              {problem ? <Alert variant="error">{problem}</Alert> : null}
              <ProductOptionsFields rows={rows} onChange={setRows} />
              <div className="flex items-center gap-2">
                <Checkbox
                  id="create-missing"
                  checked={createMissing}
                  onCheckedChange={setCreateMissing}
                />
                <Label htmlFor="create-missing">
                  Add a variant for every missing combination, at the first variant's price
                </Label>
              </div>
            </FocusModalBody>
            <FocusModalFooter>
              <FocusModalClose asChild>
                <Button type="button" variant="secondary" disabled={save.isPending}>
                  Cancel
                </Button>
              </FocusModalClose>
              <Button type="submit" isLoading={save.isPending}>
                Save options
              </Button>
            </FocusModalFooter>
          </form>
        </FocusModalContent>
      </FocusModal>
    </>
  )
}
