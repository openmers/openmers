import { Badge, Button, cn, DotLoader, GlintText, Text } from "@openmers/ui"
import { Check, ChevronRight, Sparkles, X } from "@openmers/ui/icons"
import type { ReactNode } from "react"
import { Rise } from "../../components/Rise"
import { statusLabel } from "../../lib/statusLabel"
import { m } from "../../paraglide/messages.js"
import { offerPart } from "../offers/offerParts"
import { Mascot } from "./Mascot"
import { toolStep } from "./toolStep"

// Building blocks of the chat transcript; the agent loop will feed them once it exists.

export function ChatMessage({ role, children }: { role: "user" | "agent"; children: ReactNode }) {
  return (
    <div
      className={cn(
        "text-sm max-w-4/5 rounded-lg px-3 py-2",
        role === "user" ? "self-end whitespace-pre-wrap bg-secondary" : "self-start bg-card",
      )}
    >
      {children}
    </div>
  )
}

const mark = "grid size-4.5 shrink-0 place-items-center rounded-full"

/** A line of the agent's work that opens to show what is behind it. */
function Step({ summary, children }: { summary: ReactNode; children: ReactNode }) {
  return (
    <details className="group text-sm">
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-sm text-muted-foreground outline-none focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-solid [&::-webkit-details-marker]:hidden">
        {summary}
        <ChevronRight
          aria-hidden
          className="size-3 opacity-0 transition group-open:rotate-90 group-open:opacity-100 group-hover:opacity-100 rtl:-scale-x-100"
        />
      </summary>
      <div className="ms-6.5 mt-1 flex flex-col gap-1 border-s ps-3 text-muted-foreground">
        {children}
      </div>
    </details>
  )
}

/** The model's reasoning summary, collapsed by default. */
export function ReasoningCard({ children }: { children: ReactNode }) {
  return (
    <Step
      summary={
        <>
          <span className={mark}>
            <Sparkles aria-hidden className="size-3.5" />
          </span>
          <span>{m.reasoning()}</span>
        </>
      }
    >
      <div className="whitespace-pre-wrap">{children}</div>
    </Step>
  )
}

type ToolStatus = "running" | "done" | "failed"

/** What the agent does before it writes. */
export function Thinking() {
  return (
    <Rise role="status" className="flex items-center gap-2 text-sm">
      <Mascot thinking className="size-7 shrink-0" />
      <GlintText>{m.step_thinking()}</GlintText>
    </Rise>
  )
}

/** One step of the agent; opened, it shows the tool with its short input and result. */
export function ToolCallCard({
  name,
  status,
  input,
  children,
}: {
  name: string
  status: ToolStatus
  input?: string
  children?: ReactNode
}) {
  return (
    // an old step just stands there; only one that starts now comes up
    <Rise {...(status === "running" ? {} : { initial: false })}>
      <Step
        summary={
          <>
            {status === "running" ? (
              <span className={mark}>
                <DotLoader />
              </span>
            ) : (
              <span
                className={cn(
                  mark,
                  status === "done"
                    ? "bg-primary text-primary-foreground"
                    : "bg-destructive text-destructive-foreground",
                )}
              >
                {status === "done" ? (
                  <Check aria-hidden className="size-3" />
                ) : (
                  <X aria-hidden className="size-3" />
                )}
              </span>
            )}
            {status === "running" ? (
              <GlintText>{toolStep(name, false)}</GlintText>
            ) : (
              <span>{toolStep(name, status === "done")}</span>
            )}
            {status === "failed" ? (
              <span className="text-destructive">{statusLabel(status)}</span>
            ) : (
              <span className="sr-only">{statusLabel(status)}</span>
            )}
          </>
        }
      >
        <Text size="xsmall" family="mono">
          {name}
        </Text>
        {input && (
          <Text size="xsmall" family="mono" className="break-all">
            {input}
          </Text>
        )}
        {children}
      </Step>
    </Rise>
  )
}

/** A question from the agent with one button per option. */
export function QuestionCard({
  question,
  options,
  onAnswer,
}: {
  question: string
  options: string[]
  onAnswer: (option: string) => void
}) {
  return (
    <div className="flex flex-col gap-2 rounded-lg border bg-card p-3">
      <Text size="small" weight="plus">
        {question}
      </Text>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <Button key={option} size="small" variant="secondary" onClick={() => onAnswer(option)}>
            {option}
          </Button>
        ))}
      </div>
    </div>
  )
}

/** The store preview element picked by the admin, shown above the composer. */
export function ElementChip({
  element,
  onDismiss,
}: {
  element: { selector: string; text?: string }
  onDismiss: () => void
}) {
  return (
    <div className="flex items-center justify-between gap-2 border-t px-3 py-2">
      <div className="flex min-w-0 items-center gap-2">
        <Badge color="blue">{m.element()}</Badge>
        <Text size="small" className="truncate">
          {offerPart(element.selector) ?? element.selector}
          {element.text ? ` — ${element.text}` : ""}
        </Text>
      </div>
      <Button
        type="button"
        size="small"
        variant="transparent"
        aria-label={m.remove_selected_element()}
        onClick={onDismiss}
      >
        {m.dismiss()}
      </Button>
    </div>
  )
}
