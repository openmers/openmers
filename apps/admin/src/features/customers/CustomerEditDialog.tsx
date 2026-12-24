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
  Hint,
  Input,
  Label,
  toast,
} from "@openmers/ui"
import { useMutation } from "@tanstack/react-query"
import type { FormEvent } from "react"
import { rpc } from "../../lib/api"
import { customerWriteMessage } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import type { Contact } from "./CustomerContact"

const FIELDS = [
  { name: "firstName", label: m.first_name(), type: "text" },
  { name: "lastName", label: m.last_name(), type: "text" },
  { name: "email", label: m.email(), type: "email" },
  { name: "phone", label: m.phone(), type: "tel" },
] as const

/** Corrects who the customer is; the e-mail stays fixed when they sign in with it. */
export function CustomerEditDialog({
  id,
  contact,
  onClose,
  onSaved,
}: {
  id: string
  contact: Contact
  onClose: () => void
  onSaved: () => Promise<unknown>
}) {
  const save = useMutation({
    mutationFn: async (input: Parameters<typeof rpc.admin.customers.update>[0]) => {
      await rpc.admin.customers.update(input)
      await onSaved()
    },
    onSuccess: () => {
      toast.success(m.customer_saved())
      onClose()
    },
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const value = (name: string) => String(data.get(name) ?? "").trim()
    save.mutate({
      id,
      version: contact.version,
      firstName: value("firstName"),
      lastName: value("lastName"),
      phone: value("phone"),
      ...(contact.hasAccount ? {} : { email: value("email") }),
    })
  }

  return (
    <FocusModal open onOpenChange={(open) => !open && onClose()}>
      <FocusModalContent>
        <form onSubmit={submit}>
          <FocusModalHeader>
            <FocusModalTitle>{m.edit_customer()}</FocusModalTitle>
          </FocusModalHeader>
          <FocusModalBody className="flex flex-col gap-3">
            {save.error ? <Alert variant="error">{customerWriteMessage(save.error)}</Alert> : null}
            {FIELDS.map((field) => (
              <div key={field.name} className="flex flex-col gap-1">
                <Label htmlFor={`edit-customer-${field.name}`}>{field.label}</Label>
                <Input
                  id={`edit-customer-${field.name}`}
                  name={field.name}
                  type={field.type}
                  autoComplete="off"
                  required={field.name === "email"}
                  disabled={field.name === "email" && contact.hasAccount}
                  defaultValue={contact[field.name] ?? ""}
                />
                {field.name === "email" && contact.hasAccount ? (
                  <Hint>{m.the_customer_signs_in_with_this_email_so()}</Hint>
                ) : null}
              </div>
            ))}
          </FocusModalBody>
          <FocusModalFooter>
            <FocusModalClose asChild>
              <Button type="button" variant="secondary" disabled={save.isPending}>
                {m.cancel()}
              </Button>
            </FocusModalClose>
            <Button type="submit" isLoading={save.isPending}>
              {m.save()}
            </Button>
          </FocusModalFooter>
        </form>
      </FocusModalContent>
    </FocusModal>
  )
}
