import { Alert, Text } from "@openmers/ui"
import { type ReactNode, useState } from "react"
import { toApiError } from "../../lib/apiError"
import type { StoreElement } from "../../lib/hostBridge"
import { m } from "../../paraglide/messages.js"
import { useCsvAttachment } from "./ChatAttachment"
import { ChatComposer } from "./ChatComposer"
import { ElementChip, Thinking } from "./ChatParts"
import { DraftLook } from "./DraftLook"
import { Transcript } from "./Transcript"
import type { useAgent } from "./useAgent"
import { useShowDraft } from "./useShowDraft"
import { useShowScreen } from "./useShowScreen"
import { useStartChat } from "./useStartChat"
import { useStickToBottom } from "./useStickToBottom"

/** The messages of one chat and the box to write in; the first message of a new one opens it. */
export function Conversation({
  agent,
  sessionId,
  page,
  ask,
  element,
  onDismissElement,
  onStarted,
  empty,
}: {
  agent: ReturnType<typeof useAgent>
  sessionId?: string
  page?: { path: string; title?: string }
  /** Words another screen puts into the box; each new `id` once. */
  ask?: { id: number; text?: string }
  element?: StoreElement
  onDismissElement?: () => void
  onStarted: (sessionId: string) => void
  /** Shown while there is no chat yet. */
  empty: ReactNode
}) {
  const [draft, setDraft] = useState(ask?.text ?? "")
  const [asked, setAsked] = useState(ask?.id)
  if (ask && ask.id !== asked) {
    setAsked(ask.id)
    if (ask.text) setDraft(ask.text)
  }
  const [picked, setPicked] = useState<{ sessionId?: string; model: string }>()
  const csv = useCsvAttachment()
  const start = useStartChat()
  const { configured, running } = agent
  useShowDraft(agent.transcript.data)
  useShowScreen(agent.transcript.data)
  const list = useStickToBottom(agent.transcript.data, agent.live)
  const models = agent.status.data?.models ?? []
  const sessionModel =
    agent.transcript.data?.session.model ?? agent.status.data?.defaultModel ?? models[0] ?? ""
  const model = picked && picked.sessionId === sessionId ? picked.model : sessionModel
  const working = agent.transcript.data?.toolCalls.some(({ status }) => status === "running")
  const awaiting = agent.transcript.data?.session.status === "awaiting_approval"
  const failure = agent.send.error ?? start.error

  function submit(text: string) {
    const input = {
      text,
      model,
      ...(page ? { page } : {}),
      ...(element ? { element } : {}),
      ...(csv.attachment ? { attachment: csv.attachment } : {}),
    }
    const sent = () => {
      // what was typed meanwhile stays
      setDraft((now) => (now.trim() === text ? "" : now))
      csv.clear()
      onDismissElement?.()
    }
    if (sessionId) agent.send.mutate(input, { onSuccess: sent })
    else
      start.mutate(input, {
        onSuccess: (id) => {
          sent()
          onStarted(id)
        },
      })
  }

  return (
    <>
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
        {configured && !sessionId ? empty : null}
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
        {running && !agent.live.text && !working ? <Thinking /> : null}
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
        {failure ? (
          <Alert variant="error">
            <Text size="small">{toApiError(failure).message}</Text>
          </Alert>
        ) : null}
      </div>
      {element && <ElementChip element={element} onDismiss={() => onDismissElement?.()} />}
      <div className="p-3">
        <ChatComposer
          draft={draft}
          onDraft={setDraft}
          onSubmit={submit}
          csv={csv}
          models={models}
          model={model}
          onModel={(next) => setPicked({ sessionId, model: next })}
          pending={running || agent.send.isPending || start.isPending}
          disabled={!configured || awaiting}
        />
      </div>
    </>
  )
}
