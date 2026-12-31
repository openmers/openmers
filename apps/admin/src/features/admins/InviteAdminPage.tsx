import { Alert, Button, Hint, Input, Label, toast } from "@openmers/ui"
import { Plus, Trash2 } from "@openmers/ui/icons"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useRef, useState } from "react"
import { SettingsForm } from "../../components/SettingsForm"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { NotFound } from "../shell/NotFound"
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
export function InviteAdminPage() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const { can } = usePermissions()
  const [values, setValues] = useState<InviteValues>(emptyInvite)
  const [errors, setErrors] = useState<InviteErrors>({})
  const nextRowId = useRef(1)
  const roles = useQuery({
    ...rpc.admin.roles.list.queryOptions(),
    enabled: can("roles:read"),
  })
  const channels = useQuery({
    ...rpc.admin.channels.list.queryOptions(),
    enabled: can("channels:read"),
  })
  const queryError =
    roles.error || channels.error ? toApiError(roles.error ?? channels.error).message : undefined

  const create = useMutation({
    mutationFn: (input: InviteInput) => rpc.admin.invites.create(input),
    onSuccess: () => {
      toast.success(m.invite_sent())
      void queryClient.invalidateQueries({ queryKey: rpc.admin.admins.key() })
      void navigate({ to: "/settings/admins", ignoreBlocker: true })
    },
    onError: (error) => setErrors({ form: toApiError(error).message }),
  })

  function submit() {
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

  if (!can("admins:write")) return <NotFound />
  return (
    <SettingsForm
      title={m.invite_admin()}
      hint={m.the_invitee_sets_their_first_password_from_the()}
      closeTo="/settings/admins"
      canSave
      dirty={JSON.stringify(values) !== JSON.stringify(emptyInvite)}
      saveDisabled={Boolean(queryError)}
      saveLabel={m.send_invite()}
      noValidate
      isPending={create.isPending}
      onSave={submit}
    >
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
            <Button type="button" size="small" variant="secondary" onClick={() => removeRow(index)}>
              <Trash2 aria-hidden />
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
            <Plus aria-hidden />
            {m.add_assignment()}
          </Button>
        </div>
      </div>
    </SettingsForm>
  )
}
