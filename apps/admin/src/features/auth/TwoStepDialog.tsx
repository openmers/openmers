import {
  Alert,
  Button,
  FocusModal,
  FocusModalBody,
  FocusModalContent,
  FocusModalDescription,
  FocusModalHeader,
  FocusModalTitle,
  Input,
  Label,
  Skeleton,
  toast,
} from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { RecoveryCodes } from "./RecoveryCodes"
import { TwoStepSetup } from "./TwoStepSetup"

type Setup = { uri: string; recoveryCodes: string[] }

/** The signed-in admin's own two-step sign-in: turn on, turn off, new recovery codes. */
export function TwoStepDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <FocusModal open={open} onOpenChange={onOpenChange}>
      <FocusModalContent>
        <FocusModalHeader>
          <FocusModalTitle>Two-step sign-in</FocusModalTitle>
        </FocusModalHeader>
        <FocusModalBody className="flex flex-col gap-4">
          <TwoStepPanel />
        </FocusModalBody>
      </FocusModalContent>
    </FocusModal>
  )
}

function TwoStepPanel() {
  const queryClient = useQueryClient()
  const status = useQuery(rpc.admin.auth.twoFactorStatus.queryOptions())
  const [password, setPassword] = useState("")
  const [setup, setSetup] = useState<Setup | null>(null)
  const [codes, setCodes] = useState<string[] | null>(null)
  const refresh = () =>
    queryClient.invalidateQueries({
      queryKey: rpc.admin.auth.twoFactorStatus.queryOptions().queryKey,
    })
  const act = useMutation({
    mutationFn: async (action: "start" | "stop" | "codes") => {
      const input = { currentPassword: password }
      if (action === "start") setSetup(await rpc.admin.auth.twoFactorStart(input))
      else if (action === "codes") {
        setCodes((await rpc.admin.auth.twoFactorCodes(input)).recoveryCodes)
      } else {
        await rpc.admin.auth.twoFactorStop(input)
        setCodes(null)
        toast.success("Two-step sign-in is off")
        await refresh()
      }
      setPassword("")
    },
  })

  if (status.error) return <Alert variant="error">{toApiError(status.error).message}</Alert>
  if (!status.data) return <Skeleton className="h-24" />
  if (setup) {
    return (
      <TwoStepSetup
        setup={setup}
        onDone={async () => {
          await refresh()
          setSetup(null)
          toast.success("Two-step sign-in is on")
        }}
      />
    )
  }
  const { enabled } = status.data
  return (
    <>
      <FocusModalDescription>
        {enabled
          ? "On. Signing in asks for your password and a code from your authenticator app."
          : "Protects your account when somebody learns your password: signing in also asks for a code from an app on your phone."}
      </FocusModalDescription>
      {codes ? <RecoveryCodes codes={codes} /> : null}
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault()
          act.mutate(enabled ? "codes" : "start")
        }}
      >
        {act.error ? (
          <Alert variant="error" role="alert">
            {toApiError(act.error).code === "INVALID_INPUT"
              ? "The current password is incorrect."
              : toApiError(act.error).message}
          </Alert>
        ) : null}
        <div className="flex flex-col gap-1">
          <Label htmlFor="two-step-password">Current password</Label>
          <Input
            id="two-step-password"
            type="password"
            autoComplete="current-password"
            maxLength={128}
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </div>
        <div className="flex gap-2">
          <Button type="submit" isLoading={act.isPending}>
            {enabled ? "New recovery codes" : "Set up"}
          </Button>
          {enabled ? (
            <Button
              type="button"
              variant="danger"
              disabled={act.isPending || password === ""}
              onClick={() => act.mutate("stop")}
            >
              Turn off
            </Button>
          ) : null}
        </div>
      </form>
    </>
  )
}
