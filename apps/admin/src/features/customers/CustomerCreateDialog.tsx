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
import { Plus } from "@openmers/ui/icons"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { type FormEvent, useState } from "react"
import { RpcError, rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"

const FIELDS = [
  { name: "email", label: m.email(), type: "email", required: true },
  { name: "firstName", label: m.first_name(), type: "text", required: false },
  { name: "lastName", label: m.last_name(), type: "text", required: false },
  { name: "phone", label: m.phone(), type: "tel", required: false },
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
        const text = typeof message === "string" ? message : m.invalid_value()
        const field = FIELDS.find((item) => item.name === key)
        if (field) errors[field.name] ??= text
        else errors.form ??= text
      }
      if (Object.keys(errors).length > 0) return errors
    }
  }
  const api = toApiError(error)
  return {
    form: api.code === "CONFLICT" ? m.a_customer_with_this_email_already_exists() : api.message,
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
      toast.success(m.customer_created())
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
        <Plus aria-hidden />
        {m.new_customer()}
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
              <FocusModalTitle>{m.new_customer()}</FocusModalTitle>
            </FocusModalHeader>
            <FocusModalBody className="flex flex-col gap-3">
              <FocusModalDescription>
                {m.no_account_or_invite_is_sent_and_no()}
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
                      className="text-xs text-destructive"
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
                  {m.cancel()}
                </Button>
              </FocusModalClose>
              <Button type="submit" isLoading={create.isPending}>
                <Plus aria-hidden />
                {m.create_customer()}
              </Button>
            </FocusModalFooter>
          </form>
        </FocusModalContent>
      </FocusModal>
    </>
  )
}
