import { Button, Checkbox, Label } from "@openmers/ui"
import { useMutation } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { AuthCard } from "./AuthCard"

const fields = [
  { name: "code", label: "Code", type: "text", autoComplete: "one-time-code", autoFocus: true },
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
      ? "The code is wrong. Check the clock of your phone and try the newest code."
      : failure?.code === "UNAUTHENTICATED"
        ? "This sign-in took too long or had too many wrong codes. Start again."
        : failure?.message

  return (
    <AuthCard
      title="Enter your code"
      description="Open your authenticator app and type the 6-digit code. No phone? Type one of your recovery codes."
      fields={fields}
      submitLabel="Continue"
      pending={verify.isPending}
      error={message}
      onSubmit={(values) => verify.mutate(values)}
      footer={
        <Button type="button" variant="transparent" onClick={onRestart}>
          Back to sign in
        </Button>
      }
    >
      <div className="flex items-center gap-2">
        <Checkbox id="trust" name="trust" />
        <Label htmlFor="trust">Don't ask again on this browser for 30 days</Label>
      </div>
    </AuthCard>
  )
}
