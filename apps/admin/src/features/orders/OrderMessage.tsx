import { Button, Text, toast } from "@openmers/ui"
import { Send } from "@openmers/ui/icons"
import { useMutation } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { NOTIFICATION_LABELS } from "../notifications/notificationTypes"

type Message = { id: string; type: string; recipient: string; canResend: boolean }

/** Which mail or SMS an entry of the order's history is, and sending the mail once more. */
export function OrderMessage({ orderId, message }: { orderId: string; message: Message }) {
  const { can } = usePermissions()
  const resend = useMutation({
    mutationFn: () => rpc.admin.orders.resendMessage({ id: orderId, messageId: message.id }),
    onSuccess: () => toast.success(m.the_mail_is_on_its_way_again()),
    onError: (error) => toast.error(toApiError(error).message),
  })
  const labels: Record<string, string> = NOTIFICATION_LABELS
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Text size="small">
        {labels[message.type] ?? message.type} · {message.recipient}
      </Text>
      {message.canResend && can("orders:write") ? (
        <Button
          type="button"
          size="small"
          variant="transparent"
          isLoading={resend.isPending}
          onClick={() => resend.mutate()}
        >
          <Send aria-hidden />
          {m.send_again()}
        </Button>
      ) : null}
    </div>
  )
}
