import { Button } from "@openmers/ui"
import { Undo2 } from "@openmers/ui/icons"
import type { rpc } from "../../lib/api"
import { m } from "../../paraglide/messages.js"
import { ApprovalCard } from "./ApprovalCard"
import { ChatMarkdown } from "./ChatMarkdown"
import { ChatMessage, ReasoningCard, ToolCallCard } from "./ChatParts"
import { KeyRequestCard } from "./KeyRequestCard"
import { TaskList } from "./TaskList"
import type { LiveTurn } from "./useAgent"

type View = Awaited<ReturnType<typeof rpc.admin.agent.sessions.get>>

// `role` here is the chat side, not an ARIA role.
const AGENT = "agent" as const

// A rejected call never ran; show it as failed rather than still running.
const toolStatus = (status: string) =>
  status === "done" ? "done" : status === "failed" || status === "rejected" ? "failed" : "running"

/** Persisted turns with their tool calls, then the text the running loop is still streaming. */
export function Transcript({
  view,
  live,
  onUndo,
  undoPending,
  onApprove,
  onReject,
  approvalPending,
}: {
  view: View
  live: LiveTurn
  onUndo?: (messageSeq: number) => void
  undoPending?: boolean
  onApprove?: (callId: string) => void
  onReject?: (callId: string) => void
  approvalPending?: boolean
}) {
  return (
    <>
      {view.messages.map((message) => (
        <div key={message.seq} className="flex flex-col gap-2">
          {message.reasoning && <ReasoningCard>{message.reasoning}</ReasoningCard>}
          {view.toolCalls
            .filter((call) => call.messageSeq === message.seq)
            .map((call) =>
              call.status === "pending_approval" && call.name === "serviceKeys_request" ? (
                <KeyRequestCard
                  key={call.callId}
                  call={call}
                  busy={approvalPending}
                  onSaved={(callId) => onApprove?.(callId)}
                  onRefuse={(callId) => onReject?.(callId)}
                />
              ) : call.status === "pending_approval" ? (
                <ApprovalCard
                  key={call.callId}
                  call={call}
                  busy={approvalPending}
                  onApprove={(callId) => onApprove?.(callId)}
                  onReject={(callId) => onReject?.(callId)}
                />
              ) : (
                <ToolCallCard
                  key={call.callId}
                  name={call.name}
                  status={toolStatus(call.status)}
                  input={call.input.length > 120 ? `${call.input.slice(0, 120)}…` : call.input}
                >
                  {call.resultSummary}
                </ToolCallCard>
              ),
            )}
          {message.text && (
            <ChatMessage role={message.role === "user" ? "user" : "agent"}>
              {message.role === "user" ? message.text : <ChatMarkdown>{message.text}</ChatMarkdown>}
            </ChatMessage>
          )}
          {message.role === "user" && message.undoable && onUndo && (
            <Button
              type="button"
              size="small"
              variant="transparent"
              className="self-end"
              disabled={undoPending}
              onClick={() => onUndo(message.seq)}
            >
              <Undo2 aria-hidden size={14} />
              {m.undo()}
            </Button>
          )}
        </div>
      ))}
      <TaskList calls={view.toolCalls} />
      {live.reasoning && <ReasoningCard>{live.reasoning}</ReasoningCard>}
      {live.text && (
        <ChatMessage role={AGENT}>
          <ChatMarkdown>{live.text}</ChatMarkdown>
        </ChatMessage>
      )}
    </>
  )
}
