import {
  Alert,
  Button,
  Hint,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  toast,
} from "@openmers/ui"
import { Plus, Trash2 } from "@openmers/ui/icons"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import {
  type AdminAssignment,
  type AdminDetail,
  type ChannelOption,
  channelCode,
  type RoleOption,
} from "./adminsForm"
import { RoleChannelPicker } from "./RoleChannelPicker"

/** Assignments table with add and remove; self changes stay disabled because the API refuses them. */
export function AdminAssignments({
  admin,
  roles,
  channels,
  canWrite,
  self,
}: {
  admin: AdminDetail
  roles: RoleOption[] | undefined
  channels: ChannelOption[] | undefined
  canWrite: boolean
  self: boolean
}) {
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState<{ roleId: string; channelId: string | null }>({
    roleId: "",
    channelId: null,
  })
  const [error, setError] = useState<string | null>(null)
  const disabled = !canWrite || self

  const refresh = () => queryClient.invalidateQueries({ queryKey: rpc.admin.admins.key() })
  const add = useMutation({
    mutationFn: () =>
      rpc.admin.admins.assign({
        adminId: admin.publicId,
        roleId: draft.roleId,
        channelId: draft.channelId,
      }),
    onSuccess: () => {
      setError(null)
      setDraft({ roleId: "", channelId: null })
      toast.success(m.assignment_added())
      void refresh()
    },
    onError: (failure) => setError(toApiError(failure).message),
  })
  const remove = useMutation({
    mutationFn: (assignment: AdminAssignment) =>
      rpc.admin.admins.unassign({
        adminId: admin.publicId,
        roleId: assignment.roleId,
        channelId: assignment.channelId,
      }),
    onSuccess: () => {
      setError(null)
      toast.success(m.assignment_removed())
      void refresh()
    },
    onError: (failure) => setError(toApiError(failure).message),
  })

  function assign() {
    if (draft.roleId === "") {
      setError(m.choose_a_role_before_adding_an_assignment())
      return
    }
    add.mutate()
  }

  return (
    <div className="flex flex-col gap-3">
      {error ? <Alert variant="error">{error}</Alert> : null}
      <Table>
        <TableHeader>
          <TableRow>
            <TableHeaderCell>{m.role()}</TableHeaderCell>
            <TableHeaderCell>{m.channel()}</TableHeaderCell>
            {canWrite ? <TableHeaderCell /> : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {admin.assignments.map((assignment) => (
            <TableRow key={`${assignment.roleId}:${assignment.channelId ?? "all"}`}>
              <TableCell>{assignment.roleCode}</TableCell>
              <TableCell>{channelCode(channels, assignment.channelId)}</TableCell>
              {canWrite ? (
                <TableCell className="flex justify-end">
                  <Button
                    size="small"
                    variant="danger"
                    disabled={disabled || remove.isPending}
                    aria-label={m.remove_3({ roleCode: assignment.roleCode })}
                    onClick={() => remove.mutate(assignment)}
                  >
                    <Trash2 aria-hidden />
                    {m.remove_2()}
                  </Button>
                </TableCell>
              ) : null}
            </TableRow>
          ))}
        </TableBody>
      </Table>

      {admin.assignments.length === 0 ? <Hint>{m.this_admin_has_no_assignments()}</Hint> : null}

      {canWrite ? (
        roles && channels ? (
          <div className="flex flex-wrap items-end gap-2">
            <RoleChannelPicker
              idPrefix="assign"
              roleId={draft.roleId}
              channelId={draft.channelId}
              roles={roles}
              channels={channels}
              disabled={disabled || add.isPending}
              onChange={setDraft}
            />
            <Button
              type="button"
              size="small"
              variant="secondary"
              disabled={disabled}
              isLoading={add.isPending}
              onClick={assign}
            >
              <Plus aria-hidden />
              {m.add_assignment()}
            </Button>
          </div>
        ) : (
          <Hint>{m.role_and_channel_lists_are_unavailable()}</Hint>
        )
      ) : null}
    </div>
  )
}
