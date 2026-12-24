import { Alert, Button, Container, Text, toast } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { SettingsSection } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import type { AdminDetail } from "./adminsForm"

/** Whether a teammate signs in with a second step, and the way back in when their phone is lost. */
export function AdminTwoStep({ admin, canReset }: { admin: AdminDetail; canReset: boolean }) {
  const queryClient = useQueryClient()
  const reset = useMutation({
    mutationFn: () => rpc.admin.admins.resetTwoFactor({ adminId: admin.publicId }),
    onSuccess: () => {
      toast.success(m.two_step_sign_in_turned_off())
      void queryClient.invalidateQueries({ queryKey: rpc.admin.admins.key() })
    },
  })
  return (
    <SettingsSection title={m.two_step_sign_in()}>
      <Container className="flex flex-col gap-3">
        {reset.error ? <Alert variant="error">{toApiError(reset.error).message}</Alert> : null}
        <Text size="small" className="text-muted-foreground">
          {admin.twoFactor
            ? m.on_if_they_lost_their_phone_and_recovery()
            : m.off_they_can_turn_it_on_from_their()}
        </Text>
        {admin.twoFactor && canReset ? (
          <Button
            type="button"
            variant="danger"
            size="small"
            className="self-start"
            isLoading={reset.isPending}
            onClick={() => reset.mutate()}
          >
            {m.turn_off_for_them()}
          </Button>
        ) : null}
      </Container>
    </SettingsSection>
  )
}
