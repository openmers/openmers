import { Alert, Button, Container, prompt, SkeletonPage, toast } from "@openmers/ui"
import { Trash2 } from "@openmers/ui/icons"
import { useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { type FormEvent, useState } from "react"
import { SettingsPage, SwitchRow } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { useUnsavedGuard } from "../../lib/useUnsavedGuard"
import { m } from "../../paraglide/messages.js"
import { BlocksPreview } from "../messages/BlocksPreview"
import { messageTitle } from "../messages/ChannelField"
import { type Content, ContentFields, contentOf, savedOf } from "../messages/ContentFields"
import { TemplateMenu } from "../messages/TemplateMenu"
import { TestSendButton } from "../messages/TestSendButton"
import { NotFound } from "../shell/NotFound"
import { usePageTitle } from "../shell/usePageTitle"
import { useAutomationUpdate } from "./AutomationPage"
import { MessageTiming } from "./MessageTiming"
import type { Automation, AutomationMessage } from "./triggers"

/** One message of an automation: when it goes out, to whom and what it says. */
export function MessagePage({
  automationId,
  messageId,
}: Record<"automationId" | "messageId", string>) {
  const input = { id: automationId }
  const query = useQuery(rpc.admin.automations.get.queryOptions({ input }))
  const message = query.data?.messages.find(({ id }) => id === messageId)
  usePageTitle(
    message && messageTitle(message),
    query.data && { label: query.data.name, to: `/automations/${automationId}` },
  )
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <SkeletonPage />
  if (!message) return <NotFound />
  return <MessageForm automation={query.data} message={message} />
}

function MessageForm({
  automation,
  message,
}: {
  automation: Automation
  message: AutomationMessage
}) {
  const canWrite = usePermissions().can("customers:write")
  const navigate = useNavigate()
  const update = useAutomationUpdate(automation.id)
  const [values, setValues] = useState(message)
  const [content, setContent] = useState(() => contentOf(message))
  const [dirty, setDirty] = useState(false)
  useUnsavedGuard(dirty, m.your_changes_have_not_been_saved())
  const change = (part: Partial<AutomationMessage>) => {
    setValues((current) => ({ ...current, ...part }))
    setDirty(true)
  }
  const changeContent = (next: Content) => {
    setContent(next)
    setDirty(true)
  }
  const said = savedOf(content)
  const back = () =>
    navigate({
      to: "/automations/$automationId",
      params: { automationId: automation.id },
      ignoreBlocker: true,
    })

  const store = (messages: Automation["messages"], after: () => void) =>
    update.mutate({ messages }, { onSuccess: after })

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = { ...values, ...said }
    store(
      automation.messages.map((one) => (one.id === message.id ? next : one)),
      () => {
        setDirty(false)
        toast.success(m.automation_saved())
      },
    )
  }
  async function remove() {
    const title = m.delete_2({ name: messageTitle(message) })
    const description = m.aut_delete_message_hint()
    if (!(await prompt({ title, description, confirmText: m.delete() }))) return
    store(
      automation.messages.filter((one) => one.id !== message.id),
      () => void back(),
    )
  }

  const index = automation.messages.findIndex(({ id }) => id === message.id)
  return (
    <SettingsPage
      title={messageTitle(message)}
      wide
      action={
        canWrite ? (
          <TemplateMenu content={said} onPick={(next) => changeContent(contentOf(next))} />
        ) : null
      }
    >
      <form onSubmit={save} noValidate className="grid items-start gap-6 xl:grid-cols-2">
        <fieldset className="flex min-w-0 flex-col gap-4" disabled={!canWrite || update.isPending}>
          <Container className="flex flex-col gap-4">
            <SwitchRow
              label={m.wa_send_this()}
              hint={m.aut_active_hint()}
              checked={values.active}
              onChange={(active) => change({ active })}
            />
            <MessageTiming
              value={values}
              first={index === 0}
              trigger={automation.trigger}
              onChange={change}
            />
          </Container>
          <ContentFields value={content} onChange={changeContent} />
          <div className="flex flex-wrap justify-end gap-2">
            {automation.messages.length > 1 ? (
              <Button
                type="button"
                variant="danger"
                className="me-auto"
                onClick={() => void remove()}
              >
                <Trash2 aria-hidden />
                {m.delete()}
              </Button>
            ) : null}
            <Button type="button" variant="secondary" onClick={() => void back()}>
              {m.go_back()}
            </Button>
            <TestSendButton
              channel={message.channel}
              disabled={dirty}
              send={(phone) =>
                rpc.admin.automations.testSend({ id: automation.id, message: message.id, phone })
              }
            />
            <Button
              type="submit"
              isLoading={update.isPending}
              disabled={!dirty || Number.isNaN(values.waitHours)}
            >
              {m.save()}
            </Button>
          </div>
        </fieldset>
        <div className="xl:sticky xl:top-4">
          <BlocksPreview content={said} />
        </div>
      </form>
    </SettingsPage>
  )
}
