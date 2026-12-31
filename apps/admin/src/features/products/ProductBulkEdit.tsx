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
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
} from "@openmers/ui"
import { Pencil } from "@openmers/ui/icons"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { type ProductStatus, statusLabel } from "./productFormState"

const KEEP = "keep"
const plural = (n: number) => m.products_2({ count: n })
const FIELDS = [
  { name: "vendor", label: m.brand(), list: false },
  { name: "productType", label: m.product_type(), list: false },
  { name: "addTags", label: m.add_tags(), list: true },
  { name: "removeTags", label: m.remove_tags(), list: true },
] as const

/** The same change on every selected product; a field left empty stays as it is. */
export function ProductBulkEdit({
  items,
  onDone,
  onError,
}: {
  items: { publicId: string; version: number }[]
  onDone: () => void
  onError: (message: string | null) => void
}) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [status, setStatus] = useState<ProductStatus | typeof KEEP>(KEEP)
  const change = useMutation({
    mutationFn: rpc.admin.products.updateMany,
    onMutate: () => onError(null),
    onSuccess: (results) => {
      const failed = results.filter((result) => !result.ok).length
      if (results.length > failed)
        toast.success(m.changed_2({ count: plural(results.length - failed) }))
      // usually a version conflict (changed since the list loaded); the refetch below fixes it
      if (failed > 0) onError(m.could_not_be_changed_try_again({ failed: plural(failed) }))
      onDone()
      void queryClient.invalidateQueries({ queryKey: rpc.admin.products.key() })
    },
    onError: (error) => onError(toApiError(error).message),
    onSettled: () => setOpen(false),
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const patch: Record<string, string | string[]> = status === KEEP ? {} : { status }
    for (const { name, list } of FIELDS) {
      const text = String(form.get(name) ?? "").trim()
      const tags = text.split(",").flatMap((tag) => tag.trim() || [])
      if (list ? tags.length > 0 : text) patch[name] = list ? tags : text
    }
    if (Object.keys(patch).length === 0) return setOpen(false)
    change.mutate({ items, patch })
  }

  return (
    <FocusModal
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        setStatus(KEEP)
      }}
    >
      <Button
        type="button"
        size="small"
        variant="secondary"
        disabled={items.length === 0 || change.isPending}
        onClick={() => {
          setStatus(KEEP)
          setOpen(true)
        }}
      >
        <Pencil aria-hidden />
        {m.edit_5({ detail: items.length > 0 ? ` (${items.length})` : "" })}
      </Button>
      <FocusModalContent>
        <form onSubmit={submit}>
          <FocusModalHeader>
            <FocusModalTitle>{m.edit_6({ count: plural(items.length) })}</FocusModalTitle>
          </FocusModalHeader>
          <FocusModalBody className="flex flex-col gap-3">
            <FocusModalDescription>{m.what_you_fill_in_is_changed_on_all()}</FocusModalDescription>
            <div className="flex flex-col gap-1">
              <Label id="bulk-status-label">{m.status()}</Label>
              <Select
                value={status}
                onValueChange={(value) => setStatus(value as ProductStatus | typeof KEEP)}
              >
                <SelectTrigger aria-labelledby="bulk-status-label">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={KEEP}>{m.leave_as_it_is()}</SelectItem>
                  {Object.entries(statusLabel).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {FIELDS.map(({ name, label, list }) => (
              <div key={name} className="flex flex-col gap-1">
                <Label htmlFor={`bulk-${name}`}>{label}</Label>
                <Input
                  id={`bulk-${name}`}
                  name={name}
                  maxLength={200}
                  placeholder={list ? m.separate_with_commas() : undefined}
                />
              </div>
            ))}
          </FocusModalBody>
          <FocusModalFooter>
            <FocusModalClose asChild>
              <Button type="button" variant="secondary" disabled={change.isPending}>
                {m.cancel()}
              </Button>
            </FocusModalClose>
            <Button type="submit" isLoading={change.isPending}>
              {m.save()}
            </Button>
          </FocusModalFooter>
        </form>
      </FocusModalContent>
    </FocusModal>
  )
}
