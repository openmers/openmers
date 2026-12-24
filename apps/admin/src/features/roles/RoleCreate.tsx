import {
  Container,
  Heading,
  Hint,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
} from "@openmers/ui"
import { useMutation, useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { PageContainer } from "../shell/PageContainer"
import { RoleForm } from "./RoleForm"
import { fromPreset, rolePresets } from "./rolePresets"
import {
  buildCreate,
  emptyRole,
  type FieldErrors,
  type RoleCreateInput,
  type RoleFormValues,
} from "./rolesForm"

/** New role; `create` carries the initial permission set in the same call. */
export function RoleCreate() {
  const navigate = useNavigate()
  const { can } = usePermissions()
  const [values, setValues] = useState<RoleFormValues>(emptyRole)
  const [errors, setErrors] = useState<FieldErrors>({})
  const permissions = useQuery({
    ...rpc.admin.roles.permissions.queryOptions(),
    enabled: can("roles:read"),
  })

  const create = useMutation({
    mutationFn: (input: RoleCreateInput) => rpc.admin.roles.create(input),
    onSuccess: (result) => {
      toast.success(m.role_created())
      void navigate({ to: "/settings/roles/$roleId", params: { roleId: result.publicId } })
    },
    onError: (error) => setErrors({ form: toApiError(error).message }),
  })

  function submit() {
    const { input, errors: found } = buildCreate(values)
    setErrors(found)
    if (Object.keys(found).length === 0) create.mutate(input)
  }

  function startFrom(code: string) {
    const preset = fromPreset(code, permissions.data ?? [])
    if (!preset) return
    setValues(preset)
    setErrors({})
  }

  return (
    <PageContainer>
      <Container className="flex flex-col gap-4">
        <Heading level="h1">{m.new_role()}</Heading>
        {can("roles:write") && permissions.data ? (
          <div className="flex flex-col gap-1">
            <Label htmlFor="preset">{m.start_from()}</Label>
            <Select onValueChange={startFrom}>
              <SelectTrigger id="preset">
                <SelectValue placeholder={m.an_empty_role()} />
              </SelectTrigger>
              <SelectContent>
                {rolePresets.map((preset) => (
                  <SelectItem key={preset.code} value={preset.code}>
                    {preset.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Hint>{m.fills_the_form_below_you_can_change_every()}</Hint>
          </div>
        ) : null}
      </Container>
      <RoleForm
        mode="create"
        values={values}
        errors={errors}
        canSave={can("roles:write")}
        isSystem={false}
        pending={create.isPending}
        permissions={permissions.data ?? []}
        permissionsError={permissions.error ? toApiError(permissions.error).message : null}
        onChange={setValues}
        onSubmit={submit}
      />
    </PageContainer>
  )
}
