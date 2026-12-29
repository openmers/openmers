import { Alert, Button, Container, prompt, Skeleton, toast } from "@openmers/ui"
import { useMutation, useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { type FormEvent, useState } from "react"
import { SettingsPage, SwitchRow } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { useUnsavedGuard } from "../../lib/useUnsavedGuard"
import { m } from "../../paraglide/messages.js"
import { TextField } from "../messages/BlockFields"
import { BlockList, edited } from "../messages/BlockList"
import { BlocksPreview } from "../messages/BlocksPreview"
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
    message && (message.subject || m.no_subject_yet()),
    query.data && { label: query.data.name, to: `/automations/${automationId}` },
  )
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <Skeleton className="h-96 w-full" />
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
  const [parts, setParts] = useState(() => message.blocks.map(edited))
  const [dirty, setDirty] = useState(false)
  useUnsavedGuard(dirty, m.your_changes_have_not_been_saved())
  const change = (part: Partial<AutomationMessage>) => {
    setValues((current) => ({ ...current, ...part }))
    setDirty(true)
  }
  const blocks = parts.map(({ block }) => block)
  const back = () =>
    navigate({
      to: "/automations/$automationId",
      params: { automationId: automation.id },
      ignoreBlocker: true,
    })

  const test = useMutation({
    mutationFn: () => rpc.admin.automations.testSend({ id: automation.id, message: message.id }),
    onSuccess: (result) =>
      result.status === "sent"
        ? toast.success(m.test_sent_to_your_own_address())
        : toast.error(result.error ?? m.the_test_could_not_be_sent()),
    onError: (error) => toast.error(toApiError(error).message),
  })
  const store = (messages: Automation["messages"], after: () => void) =>
    update.mutate({ messages }, { onSuccess: after })

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = { ...values, blocks }
    store(
      automation.messages.map((one) => (one.id === message.id ? next : one)),
      () => {
        setDirty(false)
        toast.success(m.automation_saved())
      },
    )
  }
  async function remove() {
    const title = m.delete_2({ name: message.subject || m.no_subject_yet() })
    const description = m.aut_delete_message_hint()
    if (!(await prompt({ title, description, confirmText: m.delete() }))) return
    store(
      automation.messages.filter((one) => one.id !== message.id),
      () => void back(),
    )
  }

  const index = automation.messages.findIndex(({ id }) => id === message.id)
  return (
    <SettingsPage title={message.subject || m.no_subject_yet()} wide>
      <form onSubmit={save} noValidate className="grid items-start gap-6 xl:grid-cols-2">
        <fieldset className="flex min-w-0 flex-col gap-4" disabled={!canWrite || update.isPending}>
          <Container className="flex flex-col gap-4">
            <SwitchRow
              label={m.send_this_e_mail()}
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
          <Container className="flex flex-col gap-4">
            <TextField
              label={m.subject()}
              value={values.subject}
              maxLength={200}
              onChange={(subject) => change({ subject })}
            />
            <TextField
              label={m.aut_preview_text()}
              value={values.previewText}
              maxLength={200}
              placeholder={m.optional()}
              hint={m.aut_preview_text_hint()}
              onChange={(previewText) => change({ previewText })}
            />
          </Container>
          <BlockList
            value={parts}
            onChange={(next) => {
              setParts(next)
              setDirty(true)
            }}
          />
          <div className="flex flex-wrap justify-end gap-2">
            {automation.messages.length > 1 ? (
              <Button
                type="button"
                variant="danger"
                className="me-auto"
                onClick={() => void remove()}
              >
                {m.delete()}
              </Button>
            ) : null}
            <Button type="button" variant="secondary" onClick={() => void back()}>
              {m.go_back()}
            </Button>
            <Button
              type="button"
              variant="secondary"
              isLoading={test.isPending}
              disabled={dirty}
              title={dirty ? m.save_your_changes_first() : undefined}
              onClick={() => test.mutate()}
            >
              {m.send_me_a_test()}
            </Button>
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
          <BlocksPreview blocks={blocks} subject={values.subject} />
        </div>
      </form>
    </SettingsPage>
  )
}
