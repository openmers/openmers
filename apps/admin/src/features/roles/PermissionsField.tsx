import { Checkbox, Text } from "@openmers/ui"
import { m } from "../../paraglide/messages.js"
import { groupLabel, permissionLabel } from "./permissionLabels"
import { groupPermissions } from "./rolesForm"

/** Permission checkboxes grouped by their prefix; group and action are the accessible name. */
export function PermissionsField({
  permissions,
  value,
  disabled,
  describedBy,
  onChange,
}: {
  permissions: string[]
  value: string[]
  disabled: boolean
  describedBy?: string
  onChange: (permissions: string[]) => void
}) {
  const groups = groupPermissions(permissions)

  function toggle(permission: string, checked: boolean) {
    onChange(checked ? [...value, permission] : value.filter((item) => item !== permission))
  }

  if (groups.length === 0) {
    return (
      <Text size="small" className="text-muted-foreground">
        {m.no_permissions_available()}
      </Text>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {groups.map((group) => (
        <div key={group.prefix} className="flex flex-col gap-2">
          <Text size="small" weight="plus">
            {groupLabel(group.prefix)}
          </Text>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {group.permissions.map((permission) => (
              <div key={permission} className="flex items-center gap-2">
                <Checkbox
                  checked={value.includes(permission)}
                  disabled={disabled}
                  aria-label={`${groupLabel(group.prefix)}: ${permissionLabel(permission)}`}
                  aria-describedby={describedBy}
                  aria-invalid={describedBy ? true : undefined}
                  onCheckedChange={(checked) => toggle(permission, checked)}
                />
                <Text size="small">{permissionLabel(permission)}</Text>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
