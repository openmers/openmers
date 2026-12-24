import { Alert, Button, Container, Heading, Text, toast } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import type { AdminDetail } from "./adminsForm"

/** Whether a teammate signs in with a second step, and the way back in when their phone is lost. */
export function AdminTwoStep({ admin, canReset }: { admin: AdminDetail; canReset: boolean }) {
  const queryClient = useQueryClient()
  const reset = useMutation({
    mutationFn: () => rpc.admin.admins.resetTwoFactor({ adminId: admin.publicId }),
    onSuccess: () => {
      toast.success("Two-step sign-in turned off")
      void queryClient.invalidateQueries({ queryKey: rpc.admin.admins.key() })
    },
  })
  return (
    <Container className="flex flex-col gap-3">
      <Heading level="h3">Two-step sign-in</Heading>
      {reset.error ? <Alert variant="error">{toApiError(reset.error).message}</Alert> : null}
      <Text size="small" className="text-muted-foreground">
        {admin.twoFactor
          ? "On. If they lost their phone and recovery codes, turn it off so they can sign in with their password and set it up again. They are signed out."
          : "Off. They can turn it on from their own user menu."}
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
          Turn off for them
        </Button>
      ) : null}
    </Container>
  )
}
