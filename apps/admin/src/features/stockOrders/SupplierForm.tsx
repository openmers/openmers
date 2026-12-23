import type { ContractClient, contract } from "@openmers/contract"
import { Alert, Button, Container, Heading, Input, Label, Textarea, toast } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"

type Suppliers = ContractClient<typeof contract>["admin"]["suppliers"]
export type Supplier = Awaited<ReturnType<Suppliers["list"]>>["items"][number]

const FIELDS = [
  { key: "name", label: "Name", type: "text", max: 200 },
  { key: "contactName", label: "Contact person", type: "text", max: 200 },
  { key: "email", label: "E-mail", type: "email", max: 254 },
  { key: "phone", label: "Phone", type: "tel", max: 40 },
] as const
const AREAS = [
  { key: "address", label: "Address", max: 500 },
  { key: "note", label: "Note", max: 1000 },
] as const
type Values = Record<(typeof FIELDS | typeof AREAS)[number]["key"], string>

const valuesOf = (supplier: Supplier | null): Values => ({
  name: supplier?.name ?? "",
  contactName: supplier?.contactName ?? "",
  email: supplier?.email ?? "",
  phone: supplier?.phone ?? "",
  address: supplier?.address ?? "",
  note: supplier?.note ?? "",
})

/** Adds a supplier or replaces its details. */
export function SupplierForm({
  supplier,
  onClose,
}: {
  supplier: Supplier | null
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const [values, setValues] = useState(() => valuesOf(supplier))
  const save = useMutation({
    mutationFn: async () => {
      if (supplier) {
        const { id, version } = supplier
        await rpc.admin.suppliers.update({ id, version, ...values })
      } else await rpc.admin.suppliers.create(values)
    },
    onSuccess: async () => {
      toast.success("Supplier saved")
      await queryClient.invalidateQueries({ queryKey: rpc.admin.suppliers.key() })
      onClose()
    },
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (values.name.trim()) save.mutate()
  }

  return (
    <Container>
      <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
        <Heading level="h2">{supplier ? supplier.name : "New supplier"}</Heading>
        {save.error ? <Alert variant="error">{toApiError(save.error).message}</Alert> : null}
        <div className="grid gap-3 sm:grid-cols-2">
          {FIELDS.map(({ key, label, type, max }) => (
            <div key={key} className="flex flex-col gap-1">
              <Label htmlFor={`supplier-${key}`}>{label}</Label>
              <Input
                id={`supplier-${key}`}
                type={type}
                maxLength={max}
                value={values[key]}
                onChange={(event) => setValues({ ...values, [key]: event.target.value })}
              />
            </div>
          ))}
          {AREAS.map(({ key, label, max }) => (
            <div key={key} className="flex flex-col gap-1">
              <Label htmlFor={`supplier-${key}`}>{label}</Label>
              <Textarea
                id={`supplier-${key}`}
                maxLength={max}
                value={values[key]}
                onChange={(event) => setValues({ ...values, [key]: event.target.value })}
              />
            </div>
          ))}
        </div>
        <div className="flex gap-2">
          <Button type="submit" isLoading={save.isPending} disabled={!values.name.trim()}>
            Save
          </Button>
          <Button type="button" variant="secondary" onClick={onClose}>
            Back
          </Button>
        </div>
      </form>
    </Container>
  )
}
