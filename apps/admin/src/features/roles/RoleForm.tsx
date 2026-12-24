import { Alert, Button, Container, Hint, Input, Label, Text, Textarea } from "@openmers/ui"
import type { FormEvent, ReactNode } from "react"
import { m } from "../../paraglide/messages.js"
import { PermissionsField } from "./PermissionsField"
import type { FieldErrors, RoleField, RoleFormValues } from "./rolesForm"

function FieldError({ name, errors }: { name: RoleField; errors: FieldErrors }) {
  const error = errors[name]
  if (!error) return null
  return (
    <Hint id={`${name}-error`} variant="error">
      {error}
    </Hint>
  )
}

/** Controlled role fields; the caller validates against the mirrored contract rules. */
export function RoleForm({
  mode,
  values,
  errors,
  canSave,
  isSystem,
  pending,
  permissions,
  permissionsError,
  onChange,
  onSubmit,
  children,
}: {
  mode: "create" | "edit"
  values: RoleFormValues
  errors: FieldErrors
  canSave: boolean
  isSystem: boolean
  pending: boolean
  permissions: string[]
  /** Load failure of the permission list; saving stays blocked so a role is not written without it. */
  permissionsError?: string | null
  onChange: (values: RoleFormValues) => void
  onSubmit: () => void
  children?: ReactNode
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onSubmit()
  }

  return (
    <Container>
      <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
        {errors.form ? <Alert variant="error">{errors.form}</Alert> : null}
        <fieldset className="flex flex-col gap-3" disabled={!canSave}>
          <div className="flex flex-col gap-1">
            <Label htmlFor="code">{m.code()}</Label>
            <Input
              id="code"
              maxLength={64}
              value={values.code}
              readOnly={mode === "edit"}
              disabled={mode === "edit"}
              aria-invalid={errors.code ? true : undefined}
              aria-describedby={errors.code ? "code-error" : undefined}
              onChange={(event) => onChange({ ...values, code: event.target.value })}
            />
            {mode === "edit" ? <Hint>{m.the_code_identifies_the_role_and_cannot_be()}</Hint> : null}
            <FieldError name="code" errors={errors} />
          </div>

          <div className="flex flex-col gap-1">
            <Label htmlFor="name">{m.name()}</Label>
            <Input
              id="name"
              maxLength={100}
              value={values.name}
              aria-invalid={errors.name ? true : undefined}
              aria-describedby={errors.name ? "name-error" : undefined}
              onChange={(event) => onChange({ ...values, name: event.target.value })}
            />
            <FieldError name="name" errors={errors} />
          </div>

          <div className="flex flex-col gap-1">
            <Label htmlFor="description">{m.description()}</Label>
            <Textarea
              id="description"
              maxLength={500}
              value={values.description}
              aria-invalid={errors.description ? true : undefined}
              aria-describedby={errors.description ? "description-error" : undefined}
              onChange={(event) => onChange({ ...values, description: event.target.value })}
            />
            <FieldError name="description" errors={errors} />
          </div>
        </fieldset>

        {isSystem ? (
          <Text size="small">{m.superadmin_holds_every_permission()}</Text>
        ) : (
          <fieldset className="flex flex-col gap-2" disabled={!canSave}>
            <Text size="small" weight="plus">
              {m.permissions()}
            </Text>
            {permissionsError ? (
              <Alert variant="error">{m.permissions_unavailable({ permissionsError })}</Alert>
            ) : null}
            <PermissionsField
              permissions={permissions}
              value={values.permissions}
              disabled={!canSave}
              onChange={(next) => onChange({ ...values, permissions: next })}
            />
          </fieldset>
        )}

        <div className="flex items-center justify-end gap-2">
          {children}
          {canSave ? (
            <Button type="submit" isLoading={pending} disabled={Boolean(permissionsError)}>
              {mode === "create" ? m.create() : m.save()}
            </Button>
          ) : null}
        </div>
      </form>
    </Container>
  )
}
