import {
  Alert,
  Button,
  buttonVariants,
  Container,
  prompt,
  Skeleton,
  StatusBadge,
  Text,
  toast,
} from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { SettingsPage, SettingsSection } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { serverText } from "../../lib/serverText"
import { m } from "../../paraglide/messages.js"
import { ConnectForm } from "./ConnectForm"

type Status = Awaited<ReturnType<typeof rpc.admin.telegram.status>>

/** Settings → Telegram: the bot that writes new orders to the owner. */
export function TelegramPage() {
  const canWrite = usePermissions().can("settings:write")
  const query = useQuery(rpc.admin.telegram.status.queryOptions())
  const status = query.data
  return (
    <SettingsPage title="Telegram" hint={m.tg_page_hint()}>
      {query.error ? (
        <Alert variant="error">{toApiError(query.error).message}</Alert>
      ) : !status ? (
        <Skeleton className="h-48 w-full" />
      ) : status.state === "off" ? (
        canWrite ? (
          <ConnectForm />
        ) : (
          <Container>
            <Text size="small">{m.tg_not_connected()}</Text>
          </Container>
        )
      ) : (
        <>
          <Connected status={status} canWrite={canWrite} />
          <Owner status={status} canWrite={canWrite} />
        </>
      )}
    </SettingsPage>
  )
}

const LOOKS = {
  on: { color: "green", label: m.wa_on() },
  error: { color: "red", label: m.wa_error() },
} as const

function Connected({ status, canWrite }: { status: Status; canWrite: boolean }) {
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
      {failure ? <Alert variant="warning">{m.wa_failure({ reason: failure })}</Alert> : null}
      {canWrite ? (
        <div className="flex flex-wrap justify-end gap-2">
          {status.state === "error" ? (
            <Button type="button" variant="secondary" onClick={() => void refresh()}>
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

/** Who gets the new orders: a bot writes only to somebody who opened it first. */
function Owner({ status: { owner, joinUrl }, canWrite }: { status: Status; canWrite: boolean }) {
  return (
    <SettingsSection title={m.tg_orders()} hint={m.tg_orders_hint()}>
      <Container className="flex flex-wrap items-center justify-between gap-3">
        <Text size="small" className="min-w-0 break-words">
          {owner ? m.tg_owner({ name: owner }) : m.tg_no_owner()}
        </Text>
        {canWrite && joinUrl ? (
          <a
            href={joinUrl}
            target="_blank"
            rel="noreferrer"
            className={buttonVariants({ variant: "secondary" })}
          >
            {owner ? m.tg_change_owner() : m.tg_be_owner()}
          </a>
        ) : null}
      </Container>
    </SettingsSection>
  )
}
