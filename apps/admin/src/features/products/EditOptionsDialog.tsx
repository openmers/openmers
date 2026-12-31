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
import { Pencil } from "@openmers/ui/icons"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { rpc } from "../../lib/api"
import { m } from "../../paraglide/messages.js"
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
      toast.success(created > 0 ? m.options_saved_variants_added({ created }) : m.options_saved())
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
        <Pencil aria-hidden />
        {m.edit_options()}
      </Button>
      <FocusModal open={open} onOpenChange={show}>
        <FocusModalContent>
          <form onSubmit={submit}>
            <FocusModalHeader>
              <FocusModalTitle>{m.options()}</FocusModalTitle>
            </FocusModalHeader>
            <FocusModalBody className="flex flex-col gap-4">
              <FocusModalDescription>
                {m.existing_variants_get_the_first_value_of_a()}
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
                  {m.add_a_variant_for_every_missing_combination_at()}
                </Label>
              </div>
            </FocusModalBody>
            <FocusModalFooter>
              <FocusModalClose asChild>
                <Button type="button" variant="secondary" disabled={save.isPending}>
                  {m.cancel()}
                </Button>
              </FocusModalClose>
              <Button type="submit" isLoading={save.isPending}>
                {m.save_options()}
              </Button>
            </FocusModalFooter>
          </form>
        </FocusModalContent>
      </FocusModal>
    </>
  )
}
