import {
  Alert,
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
  toast,
} from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { type FormEvent, useState } from "react"
import { RpcError, rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"

const FIELDS = [
  { name: "email", label: "Email", type: "email", required: true },
  { name: "firstName", label: "First name", type: "text", required: false },
  { name: "lastName", label: "Last name", type: "text", required: false },
  { name: "phone", label: "Phone", type: "tel", required: false },
] as const

type FieldName = (typeof FIELDS)[number]["name"]
type FieldErrors = Partial<Record<FieldName | "form", string>>

/** Server validation issues land on the matching field; other errors stay in the form alert. */
function fieldErrorsOf(error: unknown): FieldErrors {
  if (!error) return {}
  if (error instanceof RpcError) {
    const issues = (error.data as { issues?: unknown } | undefined)?.issues
    if (Array.isArray(issues)) {
      const errors: FieldErrors = {}
      for (const issue of issues) {
        const path = (issue as { path?: unknown }).path
        const message = (issue as { message?: unknown }).message
        const key = Array.isArray(path) && typeof path[0] === "string" ? path[0] : undefined
        const text = typeof message === "string" ? message : "Invalid value."
        const field = FIELDS.find((item) => item.name === key)
        if (field) errors[field.name] ??= text
        else errors.form ??= text
      }
      if (Object.keys(errors).length > 0) return errors
    }
  }
  const api = toApiError(error)
  return {
    form: api.code === "CONFLICT" ? "A customer with this email already exists." : api.message,
  }
}

/** "New customer" action: creates a profile in the current channel and opens it. */
export function CustomerCreateDialog() {
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const create = useMutation({
    mutationFn: (input: { email: string; firstName: string; lastName: string; phone: string }) =>
      rpc.admin.customers.create(input),
    onSuccess: ({ id }) => {
      toast.success("Customer created")
      setOpen(false)
      void queryClient.invalidateQueries({ queryKey: rpc.admin.customers.list.key() })
      void navigate({ to: "/customers/$customerId", params: { customerId: id } })
    },
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const value = (name: string) => String(data.get(name) ?? "").trim()
    create.mutate({
      email: value("email"),
      firstName: value("firstName"),
      lastName: value("lastName"),
      phone: value("phone"),
    })
  }

  const errors = fieldErrorsOf(create.error)

  return (
    <>
      <Button variant="secondary" size="small" onClick={() => setOpen(true)}>
        New customer
      </Button>
      <FocusModal
        open={open}
        onOpenChange={(next) => {
          create.reset()
          setOpen(next)
        }}
      >
        <FocusModalContent>
          <form onSubmit={submit}>
            <FocusModalHeader>
              <FocusModalTitle>New customer</FocusModalTitle>
            </FocusModalHeader>
            <FocusModalBody className="flex flex-col gap-3">
              <FocusModalDescription>
                No account or invite is sent and no marketing consent is recorded.
              </FocusModalDescription>
              {errors.form ? <Alert variant="error">{errors.form}</Alert> : null}
              {FIELDS.map((field) => (
                <div key={field.name} className="flex flex-col gap-1">
                  <Label htmlFor={`new-customer-${field.name}`}>{field.label}</Label>
                  <Input
                    id={`new-customer-${field.name}`}
                    name={field.name}
                    type={field.type}
                    autoComplete="off"
                    required={field.required}
                    aria-invalid={errors[field.name] ? true : undefined}
                    aria-describedby={
                      errors[field.name] ? `new-customer-${field.name}-error` : undefined
                    }
                  />
                  {errors[field.name] ? (
                    <span
                      id={`new-customer-${field.name}-error`}
                      role="alert"
                      className="txt-compact-xsmall text-fg-error"
                    >
                      {errors[field.name]}
                    </span>
                  ) : null}
                </div>
              ))}
            </FocusModalBody>
            <FocusModalFooter>
              <FocusModalClose asChild>
                <Button type="button" variant="secondary" disabled={create.isPending}>
                  Cancel
                </Button>
              </FocusModalClose>
              <Button type="submit" isLoading={create.isPending}>
                Create customer
              </Button>
            </FocusModalFooter>
          </form>
        </FocusModalContent>
      </FocusModal>
    </>
  )
}
