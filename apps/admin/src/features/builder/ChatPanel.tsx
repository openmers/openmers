import { Button, Text } from "@openmers/ui"
import { Plus } from "@openmers/ui/icons"
import { useNavigate } from "@tanstack/react-router"
import type { StoreElement } from "../../lib/hostBridge"
import { m } from "../../paraglide/messages.js"
import { Conversation } from "./Conversation"
import { useAgent } from "./useAgent"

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
  const navigate = useNavigate()
  const agent = useAgent(sessionId)
  const { configured } = agent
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

  const show = (id: string) =>
    void navigate({ to: "/s/$sessionId", params: { sessionId: id }, search: (prev) => prev })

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
          <Plus aria-hidden />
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
      <Conversation
        agent={agent}
        sessionId={sessionId}
        page={page}
        element={element}
        onDismissElement={onDismissElement}
        onStarted={show}
        empty={
          <Text size="small" className="text-muted-foreground">
            {m.start_a_new_session_to_ask_about_your()}
          </Text>
        }
      />
    </section>
  )
}
