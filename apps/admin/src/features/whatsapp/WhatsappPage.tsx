import { Alert, Button, Container, prompt, Skeleton, StatusBadge, Text, toast } from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { SettingsPage } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { serverText } from "../../lib/serverText"
import { m } from "../../paraglide/messages.js"
import { ConnectForm } from "./ConnectForm"
import { ScanCode } from "./ScanCode"

type Status = Awaited<ReturnType<typeof rpc.admin.whatsapp.status>>

/** Settings → WhatsApp: the number the shop writes marketing messages from. */
export function WhatsappPage() {
  const canWrite = usePermissions().can("settings:write")
  const query = useQuery({
    ...rpc.admin.whatsapp.status.queryOptions(),
    // The phone is being linked right now.
    refetchInterval: ({ state }) => (state.data?.state === "waiting" ? 3_000 : false),
  })
  const status = query.data
  return (
    <SettingsPage title="WhatsApp" hint={m.wa_page_hint()}>
      <Alert variant="warning">
        <Text size="small">{m.wa_risk()}</Text>
      </Alert>
      {query.error ? (
        <Alert variant="error">{toApiError(query.error).message}</Alert>
      ) : !status ? (
        <Skeleton className="h-48 w-full" />
      ) : status.state === "off" ? (
        canWrite ? (
          <ConnectForm />
        ) : (
          <Container>
            <Text size="small">{m.wa_not_connected()}</Text>
          </Container>
        )
      ) : (
        <>
          <Connected status={status} canWrite={canWrite} />
          {status.state === "waiting" && canWrite ? <ScanCode /> : null}
        </>
      )}
    </SettingsPage>
  )
}

const LOOKS = {
  on: { color: "green", label: m.wa_on() },
  waiting: { color: "orange", label: m.wa_waiting() },
  error: { color: "red", label: m.wa_error() },
} as const

function Connected({ status, canWrite }: { status: Status; canWrite: boolean }) {
  const queryClient = useQueryClient()
  const refresh = () => queryClient.invalidateQueries()
  const disconnect = useMutation({
    mutationFn: () => rpc.admin.whatsapp.disconnect(),
    onSuccess: () => {
      toast.success(m.wa_disconnected())
      return refresh()
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  const { phone, url, hears, problem } = status
  const look = LOOKS[status.state === "off" ? "waiting" : status.state]
  async function ask() {
    const title = m.wa_disconnect_title()
    const description = m.wa_disconnect_hint()
    if (await prompt({ title, description, confirmText: m.wa_disconnect() })) disconnect.mutate()
  }
  return (
    <Container className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <Text weight="plus">
            <bdi>{phone ?? m.wa_no_number()}</bdi>
          </Text>
          <Text size="small" className="break-words text-muted-foreground">
            {url}
          </Text>
        </div>
        <StatusBadge color={look.color}>{look.label}</StatusBadge>
      </div>
      {problem ? (
        <Alert variant="error">{serverText(problem) ?? m.wa_problem({ problem })}</Alert>
      ) : null}
      {hears ? null : <Alert variant="warning">{m.wa_deaf()}</Alert>}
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
