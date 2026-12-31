import { Alert, Container, SkeletonCard, Text } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { SettingsPage, SettingsSection } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { Chats } from "./Chats"
import { Connected } from "./Connected"
import { ConnectForm } from "./ConnectForm"
import { MessageForm } from "./MessageForm"
import { StepMark } from "./Step"

export type TelegramStatus = Awaited<ReturnType<typeof rpc.admin.telegram.status>>

/** How often the page looks whether somebody pressed Start in Telegram. */
const LOOK_MS = 4000

/** Settings → Telegram: three steps to new orders on the phone of the owner or in a group. */
export function TelegramPage() {
  const canWrite = usePermissions().can("settings:write")
  const [adding, setAdding] = useState(false)
  const query = useQuery({
    ...rpc.admin.telegram.status.queryOptions(),
    refetchInterval: ({ state: { data } }) =>
      canWrite && data?.state === "on" && (adding || data.chats.length === 0) ? LOOK_MS : false,
  })
  const status = query.data
  const connected = status !== undefined && status.state !== "off"
  const chosen = connected && status.chats.length > 0
  return (
    <SettingsPage wide title="Telegram" hint={m.tg_page_hint()}>
      {query.error && !status ? (
        <Alert variant="error">{toApiError(query.error).message}</Alert>
      ) : !status ? (
        <SkeletonCard className="h-48" />
      ) : (
        <>
          <SettingsSection
            icon={<StepMark n={1} done={connected} />}
            title={m.tg_connect_title()}
            action={
              <a
                href="https://docs.openmers.com/settings/telegram"
                target="_blank"
                rel="noreferrer"
                className="text-sm underline underline-offset-4"
              >
                {m.wa_how()}
              </a>
            }
          >
            {connected ? (
              <Connected status={status} canWrite={canWrite} />
            ) : canWrite ? (
              <ConnectForm />
            ) : (
              <Container>
                <Text size="small">{m.tg_not_connected()}</Text>
              </Container>
            )}
          </SettingsSection>
          <SettingsSection
            icon={<StepMark n={2} done={chosen} />}
            title={m.tg_orders()}
            hint={m.tg_orders_hint()}
          >
            {connected ? (
              <Chats status={status} canWrite={canWrite} adding={adding} setAdding={setAdding} />
            ) : null}
          </SettingsSection>
          <SettingsSection
            icon={<StepMark n={3} done={chosen} />}
            title={m.tg_message()}
            hint={m.tg_message_hint()}
          >
            {connected ? (
              // A saved text comes back from the server and starts the form anew.
              <MessageForm key={status.template} status={status} canWrite={canWrite} />
            ) : null}
          </SettingsSection>
        </>
      )}
    </SettingsPage>
  )
}
