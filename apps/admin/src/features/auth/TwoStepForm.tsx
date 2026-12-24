import { Button, Checkbox, Label } from "@openmers/ui"
import { useMutation } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { AuthCard } from "./AuthCard"

const fields = [
  { name: "code", label: m.code(), type: "text", autoComplete: "one-time-code", autoFocus: true },
]

/** Second step of signing in: the authenticator app's code, or a recovery code. */
export function TwoStepForm({
  onDone,
  onRestart,
}: {
  onDone: () => Promise<unknown>
  onRestart: () => void
}) {
  const verify = useMutation({
    mutationFn: async (values: Record<string, string>) => {
      await rpc.admin.auth.twoFactorVerify({
        code: values.code ?? "",
        trustDevice: values.trust === "on",
      })
      await onDone()
    },
  })
  const failure = verify.error ? toApiError(verify.error) : null
  const message =
    failure?.code === "INVALID_INPUT"
      ? m.the_code_is_wrong_check_the_clock_of()
      : failure?.code === "UNAUTHENTICATED"
        ? m.this_sign_in_took_too_long_or_had()
        : failure?.message

  return (
    <AuthCard
      title={m.enter_your_code()}
      description={m.open_your_authenticator_app_and_type_the_6()}
      fields={fields}
      submitLabel={m.continue()}
      pending={verify.isPending}
      error={message}
      onSubmit={(values) => verify.mutate(values)}
      footer={
        <Button type="button" variant="transparent" onClick={onRestart}>
          {m.back_to_sign_in()}
        </Button>
      }
    >
      <div className="flex items-center gap-2">
        <Checkbox id="trust" name="trust" />
        <Label htmlFor="trust">{m.dont_ask_again_on_this_browser_for_30()}</Label>
      </div>
    </AuthCard>
  )
}
