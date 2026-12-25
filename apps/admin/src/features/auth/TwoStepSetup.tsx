import { Alert, Button, Input, Label, Text } from "@openmers/ui"
import { useMutation } from "@tanstack/react-query"
import { QRCodeSVG } from "qrcode.react"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { RecoveryCodes } from "./RecoveryCodes"

/** Scan, keep the recovery codes, then prove the app works; nothing is in force before that. */
export function TwoStepSetup({
  setup,
  onDone,
}: {
  setup: { uri: string; recoveryCodes: string[] }
  onDone: () => Promise<void>
}) {
  const [code, setCode] = useState("")
  const confirm = useMutation({
    mutationFn: async () => {
      await rpc.admin.auth.twoFactorConfirm({ code })
      await onDone()
    },
  })
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        confirm.mutate()
      }}
    >
      <Text size="small">{m.n1_scan_this_with_an_authenticator_app_google()}</Text>
      <div className="self-center rounded-md bg-white p-3">
        <QRCodeSVG value={setup.uri} size={176} title={m.setup_code_for_your_authenticator_app()} />
      </div>
      <Text size="small" className="break-all font-mono">
        {new URL(setup.uri).searchParams.get("secret")}
      </Text>
      <Text size="small">{m.n2_save_your_recovery_codes()}</Text>
      <RecoveryCodes codes={setup.recoveryCodes} />
      <div className="flex flex-col gap-1">
        <Label htmlFor="two-step-code">{m.n3_code_shown_in_the_app()}</Label>
        <Input
          id="two-step-code"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={7}
          required
          value={code}
          onChange={(event) => setCode(event.target.value)}
        />
      </div>
      {confirm.error ? (
        <Alert variant="error" role="alert">
          {toApiError(confirm.error).code === "INVALID_INPUT"
            ? m.the_code_is_wrong_check_the_clock_of()
            : toApiError(confirm.error).message}
        </Alert>
      ) : null}
      <Button type="submit" className="self-start" isLoading={confirm.isPending}>
        {m.turn_on()}
      </Button>
    </form>
  )
}
