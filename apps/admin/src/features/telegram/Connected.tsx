import { Alert, Button, Container, prompt, StatusBadge, Text, toast } from "@openmers/ui"
import { RefreshCw } from "@openmers/ui/icons"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { serverText } from "../../lib/serverText"
import { m } from "../../paraglide/messages.js"
import type { TelegramStatus as Status } from "./TelegramPage"

const LOOKS = {
  on: { color: "green", label: m.wa_on() },
  error: { color: "red", label: m.wa_error() },
} as const

/** The bot, how it is doing, and letting go of it. */
export function Connected({ status, canWrite }: { status: Status; canWrite: boolean }) {
  const queryClient = useQueryClient()
  const refresh = () => queryClient.invalidateQueries()
  const disconnect = useMutation({
    mutationFn: () => rpc.admin.telegram.disconnect(),
    onSuccess: () => {
      toast.success(m.tg_disconnected())
      return refresh()
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  const { username, name, problem, failure } = status
  const look = LOOKS[status.state === "error" ? "error" : "on"]
  async function ask() {
    const title = m.tg_disconnect_title()
    const description = m.tg_disconnect_hint()
    if (await prompt({ title, description, confirmText: m.wa_disconnect() })) disconnect.mutate()
  }
  return (
    <Container className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <Text weight="plus" className="break-words">
            {name}
          </Text>
          <a
            href={`https://t.me/${username}`}
            target="_blank"
            rel="noreferrer"
            className="self-start text-sm text-muted-foreground underline underline-offset-4"
          >
            <bdi>@{username}</bdi>
          </a>
        </div>
        <StatusBadge color={look.color}>{look.label}</StatusBadge>
      </div>
      {problem ? <Alert variant="error">{serverText(problem) ?? problem}</Alert> : null}
      {failure ? (
        <Alert variant="warning">{m.wa_failure({ reason: serverText(failure) ?? failure })}</Alert>
      ) : null}
      {canWrite ? (
        <div className="flex flex-wrap justify-end gap-2">
          {status.state === "error" ? (
            <Button type="button" variant="secondary" onClick={() => void refresh()}>
              <RefreshCw aria-hidden />
              {m.try_again()}
            </Button>
          ) : null}
          <Button
            type="button"
            variant="danger"
            isLoading={disconnect.isPending}
            onClick={() => void ask()}
          >
            {m.wa_disconnect()}
          </Button>
        </div>
      ) : null}
    </Container>
  )
}
