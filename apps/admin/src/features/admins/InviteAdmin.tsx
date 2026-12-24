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
  Hint,
  Input,
  Label,
  toast,
} from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useRef, useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import {
  buildInvite,
  emptyInvite,
  type InviteErrors,
  type InviteInput,
  type InviteValues,
  MAX_INVITE_ASSIGNMENTS,
} from "./adminsForm"
import { RoleChannelPicker } from "./RoleChannelPicker"

/** Invites an admin by email with optional initial role assignments. */
export function InviteAdmin() {
  const queryClient = useQueryClient()
  const { can } = usePermissions()
  const [open, setOpen] = useState(false)
  const [values, setValues] = useState<InviteValues>(emptyInvite)
  const [errors, setErrors] = useState<InviteErrors>({})
  const nextRowId = useRef(1)
  const roles = useQuery({
    ...rpc.admin.roles.list.queryOptions(),
    enabled: open && can("roles:read"),
  })
  const channels = useQuery({
    ...rpc.admin.channels.list.queryOptions(),
    enabled: open && can("channels:read"),
  })
  const queryError =
    roles.error || channels.error ? toApiError(roles.error ?? channels.error).message : undefined

  const create = useMutation({
    mutationFn: (input: InviteInput) => rpc.admin.invites.create(input),
    onSuccess: () => {
      toast.success(m.invite_sent())
      setValues(emptyInvite)
      setErrors({})
      setOpen(false)
      void queryClient.invalidateQueries({ queryKey: rpc.admin.admins.key() })
    },
    onError: (error) => setErrors({ form: toApiError(error).message }),
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const built = buildInvite(values)
    setErrors(built.errors)
    if (Object.keys(built.errors).length === 0) create.mutate(built.input)
  }

  function addRow() {
    if (values.assignments.length >= MAX_INVITE_ASSIGNMENTS) return
    setValues((current) => ({
      ...current,
      assignments: [
        ...current.assignments,
        { id: nextRowId.current++, roleId: "", channelId: null },
      ],
    }))
  }

  function removeRow(index: number) {
    setValues((current) => ({
      ...current,
      assignments: current.assignments.filter((_, at) => at !== index),
    }))
  }

  return (
    <>
      <Button
        size="small"
        variant="secondary"
        className="ms-auto"
        onClick={() => {
          setValues(emptyInvite)
          setErrors({})
          setOpen(true)
        }}
      >
        {m.invite_admin()}
      </Button>
      <FocusModal open={open} onOpenChange={setOpen}>
        <FocusModalContent>
          <form onSubmit={submit} noValidate>
            <FocusModalHeader>
              <FocusModalTitle>{m.invite_admin()}</FocusModalTitle>
            </FocusModalHeader>
            <FocusModalBody className="flex flex-col gap-3">
              <FocusModalDescription>
                {m.the_invitee_sets_their_first_password_from_the()}
              </FocusModalDescription>
              {queryError ? <Alert variant="error">{queryError}</Alert> : null}
              {errors.form ? <Alert variant="error">{errors.form}</Alert> : null}

              <div className="flex flex-col gap-1">
                <Label htmlFor="invite-email">{m.email()}</Label>
                <Input
                  id="invite-email"
                  type="email"
                  value={values.email}
                  aria-invalid={errors.email ? true : undefined}
                  aria-describedby={errors.email ? "invite-email-error" : undefined}
                  onChange={(event) => setValues({ ...values, email: event.target.value })}
                />
                {errors.email ? (
                  <Hint id="invite-email-error" variant="error" role="alert">
                    {errors.email}
                  </Hint>
                ) : null}
              </div>

              <div className="flex flex-col gap-1">
                <Label htmlFor="invite-name">{m.name()}</Label>
                <Input
                  id="invite-name"
                  value={values.name}
                  aria-invalid={errors.name ? true : undefined}
                  aria-describedby={errors.name ? "invite-name-error" : undefined}
                  onChange={(event) => setValues({ ...values, name: event.target.value })}
                />
                {errors.name ? (
                  <Hint id="invite-name-error" variant="error" role="alert">
                    {errors.name}
                  </Hint>
                ) : (
                  <Hint>{m.optional_the_email_local_part_is_used_when()}</Hint>
                )}
              </div>

              <div className="flex flex-col gap-2">
                <Label>{m.initial_assignments()}</Label>
                {values.assignments.map((assignment, index) => (
                  <div key={assignment.id} className="flex flex-wrap items-end gap-2">
                    <RoleChannelPicker
                      idPrefix={`invite-${index}`}
                      describedBy={errors.assignments ? "invite-assignments-error" : undefined}
                      roleId={assignment.roleId}
                      channelId={assignment.channelId}
                      roles={roles.data ?? []}
                      channels={channels.data ?? []}
                      disabled={create.isPending}
                      onChange={(next) =>
                        setValues((current) => ({
                          ...current,
                          assignments: current.assignments.map((item, at) =>
                            at === index ? { ...next, id: item.id } : item,
                          ),
                        }))
                      }
                    />
                    <Button
                      type="button"
                      size="small"
                      variant="secondary"
                      onClick={() => removeRow(index)}
                    >
                      {m.remove_2()}
                    </Button>
                  </div>
                ))}
                {errors.assignments ? (
                  <Hint id="invite-assignments-error" variant="error" role="alert">
                    {errors.assignments}
                  </Hint>
                ) : (
                  <Hint>{m.optional_roles_can_also_be_assigned_after_the()}</Hint>
                )}
                <div>
                  <Button
                    type="button"
                    size="small"
                    variant="secondary"
                    disabled={values.assignments.length >= MAX_INVITE_ASSIGNMENTS}
                    onClick={addRow}
                  >
                    {m.add_assignment()}
                  </Button>
                </div>
              </div>
            </FocusModalBody>
            <FocusModalFooter>
              <FocusModalClose asChild>
                <Button type="button" variant="secondary" disabled={create.isPending}>
                  {m.cancel()}
                </Button>
              </FocusModalClose>
              <Button type="submit" isLoading={create.isPending} disabled={Boolean(queryError)}>
                {m.send_invite()}
              </Button>
            </FocusModalFooter>
          </form>
        </FocusModalContent>
      </FocusModal>
    </>
  )
}
