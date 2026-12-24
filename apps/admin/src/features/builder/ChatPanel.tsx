import {
  Alert,
  Button,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Text,
  Textarea,
} from "@openmers/ui"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { toApiError } from "../../lib/apiError"
import type { StoreElement } from "../../lib/hostBridge"
import { m } from "../../paraglide/messages.js"
import { CsvAttachmentBar, CsvFileInput, useCsvAttachment } from "./ChatAttachment"
import { ElementChip } from "./ChatParts"
import { DraftLook } from "./DraftLook"
import { Transcript } from "./Transcript"
import { useAgent } from "./useAgent"
import { useShowDraft } from "./useShowDraft"
import { useStickToBottom } from "./useStickToBottom"

/** Left column: sessions, transcript, composer. Store and Admin tabs keep working without an agent. */
export function ChatPanel({
  sessionId,
  page,
  element,
  onDismissElement,
}: {
  sessionId?: string
  page?: { path: string; title?: string }
  element?: StoreElement
  onDismissElement?: () => void
}) {
  const [draft, setDraft] = useState("")
  const [picked, setPicked] = useState<{ sessionId?: string; model: string }>()
  const csv = useCsvAttachment()
  const navigate = useNavigate()
  const agent = useAgent(sessionId)
  const { configured, running } = agent
  useShowDraft(agent.transcript.data)
  const list = useStickToBottom(agent.transcript.data, agent.live)
  const models = agent.status.data?.models ?? []
  const sessionModel =
    agent.transcript.data?.session.model ?? agent.status.data?.defaultModel ?? models[0] ?? ""
  const model = picked && picked.sessionId === sessionId ? picked.model : sessionModel
  const awaiting = agent.transcript.data?.session.status === "awaiting_approval"
  const canSend =
    configured &&
    Boolean(sessionId) &&
    !running &&
    !awaiting &&
    !agent.send.isPending &&
    draft.trim().length > 0
  const sessions = agent.sessions.data?.items ?? []
  const current = sessions.find((s) => s.id === sessionId)

  async function newSession() {
    // A failed create is shown through `agent.create.isError`.
    const created = await agent.create.mutateAsync().catch(() => null)
    if (!created) return
    const { id } = created
    await agent.sessions.refetch()
    await navigate({ to: "/s/$sessionId", params: { sessionId: id }, search: (prev) => prev })
  }

  function submit() {
    if (!canSend) return
    const input = {
      text: draft.trim(),
      model,
      ...(page ? { page } : {}),
      ...(element ? { element } : {}),
      ...(csv.attachment ? { attachment: csv.attachment } : {}),
    }
    agent.send.mutate(input, {
      onSuccess: () => {
        setDraft("")
        csv.clear()
        onDismissElement?.()
      },
    })
  }

  return (
    <section aria-label={m.chat()} className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between border-b px-3 py-2">
        <Text size="small" weight="plus">
          {current?.title ?? (sessionId ? m.session_2({ sessionId }) : m.new_session())}
        </Text>
        <Button
          type="button"
          size="small"
          variant="transparent"
          disabled={!configured || agent.create.isPending}
          onClick={() => void newSession()}
        >
          {m.new()}
        </Button>
      </div>
      {sessions.length === 0 ? (
        <Text size="small" className="border-b px-3 py-2 text-muted-foreground">
          {m.no_sessions_yet()}
        </Text>
      ) : (
        <nav
          aria-label={m.sessions()}
          className="flex max-h-32 flex-col overflow-y-auto border-b p-1"
        >
          {sessions.map((s) => (
            <Button
              key={s.id}
              type="button"
              size="small"
              variant={s.id === sessionId ? "secondary" : "transparent"}
              className="shrink-0 justify-start"
              onClick={() =>
                void navigate({
                  to: "/s/$sessionId",
                  params: { sessionId: s.id },
                  search: (p) => p,
                })
              }
            >
              {s.title}
            </Button>
          ))}
        </nav>
      )}
      <div
        {...list}
        role="log"
        aria-label={m.messages()}
        aria-busy={running}
        className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3"
      >
        {!agent.status.isPending && !configured && (
          <Alert variant="warning">
            <Text size="small" weight="plus">
              {m.no_llm_key_configured()}
            </Text>
            <Text size="small" className="text-muted-foreground">
              {m.the_agent_needs_an_openai_compatible_endpoint_and()}
            </Text>
          </Alert>
        )}
        {configured && !sessionId && (
          <Text size="small" className="text-muted-foreground">
            {m.start_a_new_session_to_ask_about_your()}
          </Text>
        )}
        {agent.transcript.data && (
          <Transcript
            view={agent.transcript.data}
            live={agent.live}
            onUndo={(messageSeq) => agent.undo.mutate(messageSeq)}
            undoPending={agent.undo.isPending}
            onApprove={(callId) => agent.approve.mutate({ callId, decision: "approve" })}
            onReject={(callId) => agent.approve.mutate({ callId, decision: "reject" })}
            approvalPending={agent.approve.isPending}
          />
        )}
        {running && agent.transcript.data ? (
          <DraftLook calls={agent.transcript.data.toolCalls} />
        ) : null}
        {awaiting && (
          <Text size="small" className="text-muted-foreground">
            {m.review_the_pending_action_below_to_continue()}
          </Text>
        )}
        {agent.transcript.data?.session.status === "error" && (
          <Alert variant="error">
            <Text size="small">{m.the_agent_stopped_with_an_error_send_a()}</Text>
          </Alert>
        )}
        {agent.create.isError && (
          <Alert variant="error">
            <Text size="small">{m.a_new_session_could_not_be_started()}</Text>
          </Alert>
        )}
        {agent.send.isError && (
          <Alert variant="error">
            <Text size="small">{toApiError(agent.send.error).message}</Text>
          </Alert>
        )}
      </div>
      {element && <ElementChip element={element} onDismiss={() => onDismissElement?.()} />}
      <form
        className="flex flex-col gap-2 border-t p-3"
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
      >
        <CsvAttachmentBar attachment={csv.attachment} error={csv.error} onRemove={csv.clear} />
        <Textarea
          aria-label={m.message()}
          maxLength={8000}
          placeholder={m.ask_the_agent()}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          disabled={!configured || !sessionId || awaiting}
        />
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CsvFileInput inputRef={csv.inputRef} onPick={(file) => void csv.pick(file)} />
            <Button
              type="button"
              size="small"
              variant="transparent"
              disabled={!configured || !sessionId || awaiting}
              onClick={() => csv.inputRef.current?.click()}
            >
              {m.attach()}
            </Button>
            {models.length > 1 && (
              <Select
                size="small"
                value={model}
                disabled={!sessionId}
                onValueChange={(next) => setPicked({ sessionId, model: next })}
              >
                <SelectTrigger aria-label={m.model()}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {models.map((id) => (
                    <SelectItem key={id} value={id}>
                      {id}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
          <div className="flex gap-2">
            <Button type="button" size="small" variant="secondary" disabled>
              {m.build()}
            </Button>
            <Button type="submit" size="small" disabled={!canSend}>
              {running ? m.working() : m.send()}
            </Button>
          </div>
        </div>
      </form>
    </section>
  )
}
