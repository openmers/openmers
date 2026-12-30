import { Alert, Button, StatusBadge, Text, toast } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { serverText } from "../../lib/serverText"
import { m } from "../../paraglide/messages.js"
import type { SavedContent } from "./ContentFields"

type Chat = NonNullable<Awaited<ReturnType<typeof rpc.admin.messageTemplates.render>>["chat"]>

const LOOKS = {
  none: { color: "grey", label: m.wa_approval_none() },
  pending: { color: "orange", label: m.wa_approval_pending() },
  approved: { color: "green", label: m.wa_approval_approved() },
  rejected: { color: "red", label: m.wa_approval_rejected() },
  paused: { color: "red", label: m.wa_approval_paused() },
} as const

const HINTS = {
  none: m.wa_approval_none_hint(),
  pending: m.wa_approval_pending_hint(),
  approved: m.wa_approval_approved_hint(),
  rejected: m.wa_approval_rejected_hint(),
  paused: m.wa_approval_paused_hint(),
} as const

/** Whether Meta lets this text out, and the button that hands it in. */
export function ApprovalBar({
  chat: { approval, problem },
  blocks,
  stale,
}: {
  chat: Chat
  blocks: SavedContent["blocks"]
  /** The text was changed a moment ago, so what is known is about the one before. */
  stale: boolean
}) {
  const canWrite = usePermissions().can("customers:write")
  const queryClient = useQueryClient()
  const submit = useMutation({
    mutationFn: () => rpc.admin.whatsapp.submit({ blocks }),
    onSuccess: () => {
      toast.success(m.wa_submitted())
      return queryClient.invalidateQueries({ queryKey: rpc.admin.messageTemplates.key() })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  if (problem)
    return (
      <Alert variant="warning" className="m-3">
        {serverText(problem) ?? problem}
      </Alert>
    )
  if (!approval) return null
  const { state, reason } = approval
  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-3">
      <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
        <StatusBadge color={LOOKS[state].color}>{LOOKS[state].label}</StatusBadge>
        <Text size="small" className="text-muted-foreground">
          {HINTS[state]}
          {reason ? ` ${m.wa_approval_reason({ reason })}` : null}
        </Text>
      </div>
      {state === "none" && canWrite ? (
        <Button
          type="button"
          variant="secondary"
          disabled={stale}
          isLoading={submit.isPending}
          onClick={() => submit.mutate()}
        >
          {m.wa_submit()}
        </Button>
      ) : null}
    </div>
  )
}
