import { Alert, Button, Input, Label, Text } from "@openmers/ui"
import { useMutation } from "@tanstack/react-query"
import { QRCodeSVG } from "qrcode.react"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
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
      <Text size="small">
        1. Scan this with an authenticator app (Google Authenticator, 1Password, Microsoft
        Authenticator), or type the key into it.
      </Text>
      <div className="self-center rounded-md bg-white p-3">
        <QRCodeSVG value={setup.uri} size={176} title="Setup code for your authenticator app" />
      </div>
      <Text size="small" className="break-all font-mono">
        {new URL(setup.uri).searchParams.get("secret")}
      </Text>
      <Text size="small">2. Save your recovery codes.</Text>
      <RecoveryCodes codes={setup.recoveryCodes} />
      <div className="flex flex-col gap-1">
        <Label htmlFor="two-step-code">3. Code shown in the app</Label>
        <Input
          id="two-step-code"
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
            ? "The code is wrong. Check the clock of your phone and try the newest code."
            : toApiError(confirm.error).message}
        </Alert>
      ) : null}
      <Button type="submit" className="self-start" isLoading={confirm.isPending}>
        Turn on
      </Button>
    </form>
  )
}
