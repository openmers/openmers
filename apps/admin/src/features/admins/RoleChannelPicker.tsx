import { Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@openmers/ui"
import { m } from "../../paraglide/messages.js"
import {
  type ChannelOption,
  EVERYWHERE,
  fromChannelValue,
  type RoleOption,
  toChannelValue,
} from "./adminsForm"

/** Role and channel pickers; a `null` channel is the "Everywhere" option. */
export function RoleChannelPicker({
  idPrefix,
  roleId,
  channelId,
  roles,
  channels,
  disabled,
  describedBy,
  onChange,
}: {
  idPrefix: string
  roleId: string
  channelId: string | null
  roles: RoleOption[]
  channels: ChannelOption[]
  disabled: boolean
  describedBy?: string
  onChange: (next: { roleId: string; channelId: string | null }) => void
}) {
  return (
    <div className="flex flex-wrap items-end gap-2">
      <div className="flex flex-col gap-1">
        <Label htmlFor={`${idPrefix}-role`}>{m.role()}</Label>
        <Select
          value={roleId === "" ? undefined : roleId}
          onValueChange={(value) => onChange({ roleId: value, channelId })}
          disabled={disabled || roles.length === 0}
        >
          <SelectTrigger
            id={`${idPrefix}-role`}
            className="w-48"
            aria-describedby={describedBy}
            aria-invalid={describedBy ? true : undefined}
          >
            <SelectValue placeholder={m.select_role()} />
          </SelectTrigger>
          <SelectContent>
            {roles.map((role) => (
              <SelectItem key={role.publicId} value={role.publicId}>
                {role.code}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-col gap-1">
        <Label htmlFor={`${idPrefix}-channel`}>{m.channel()}</Label>
        <Select
          value={toChannelValue(channelId)}
          onValueChange={(value) => onChange({ roleId, channelId: fromChannelValue(value) })}
          disabled={disabled || channels.length === 0}
        >
          <SelectTrigger id={`${idPrefix}-channel`} className="w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={EVERYWHERE}>{m.everywhere()}</SelectItem>
            {channels.map((channel) => (
              <SelectItem key={channel.id} value={channel.id}>
                {channel.code}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  )
}
