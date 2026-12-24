import {
  Alert,
  Button,
  Container,
  Heading,
  Hint,
  Label,
  Skeleton,
  Text,
  Textarea,
  toast,
} from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"

type Kind = "fact" | "rule" | "note"
type MemoryItem = {
  publicId: string
  kind: Kind
  content: string
  createdAt: number
  updatedAt: number
}

/** Mirrors memoryContentSchema max(500) in packages/contract/src/admin/agentMemory.ts. */
const MEMORY_CONTENT_MAX = 500

const TEXTS: Record<Kind, { empty: string; add: string; write: string }> = {
  fact: { empty: m.no_facts_yet(), add: m.add_fact(), write: m.write_a_fact() },
  rule: { empty: m.no_rules_yet(), add: m.add_rule(), write: m.write_a_rule() },
  note: { empty: m.no_notes_yet(), add: m.add_note(), write: m.write_a_note() },
}

const GROUPS: { kind: Kind; title: string; hint: string }[] = [
  { kind: "fact", title: m.facts(), hint: m.background_the_agent_should_know_about_the_store() },
  { kind: "rule", title: m.rules(), hint: m.policies_the_agent_must_respect_when_acting() },
  { kind: "note", title: m.notes(), hint: m.anything_else_the_agent_should_keep_in_mind() },
]

/** Settings → Memory: channel-scoped facts, rules and notes always shown to the chat agent. */
export function AgentMemoryPage() {
  const query = useQuery(rpc.admin.agentMemory.list.queryOptions())
  const { can } = usePermissions()
  const canWrite = can("agent:use")

  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <Skeleton className="h-32 w-full" />

  return (
    <Container className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <Heading level="h2">{m.memory()}</Heading>
        <Text size="small" className="text-muted-foreground">
          {m.persistent_notes_the_chat_agent_sees_in_every()}
        </Text>
      </div>
      {GROUPS.map((group) => (
        <MemoryGroup
          key={group.kind}
          kind={group.kind}
          title={group.title}
          hint={group.hint}
          items={query.data.items.filter((item) => item.kind === group.kind)}
          canWrite={canWrite}
        />
      ))}
    </Container>
  )
}

function MemoryGroup({
  kind,
  title,
  hint,
  items,
  canWrite,
}: {
  kind: Kind
  title: string
  hint: string
  items: MemoryItem[]
  canWrite: boolean
}) {
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState("")
  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: rpc.admin.agentMemory.list.key() })

  const create = useMutation({
    mutationFn: () => rpc.admin.agentMemory.create({ kind, content: draft }),
    onSuccess: () => {
      setDraft("")
      toast.success(m.memory_saved())
      void invalidate()
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  return (
    <section className="flex flex-col gap-3 squircle rounded-(--radius-card) bg-card p-4 shadow-(--elevation-card)">
      <div className="flex flex-col gap-1">
        <Heading level="h3">{title}</Heading>
        <Text size="small" className="text-muted-foreground">
          {hint}
        </Text>
      </div>
      {items.length === 0 ? (
        <Text size="small" className="text-muted-foreground">
          {TEXTS[kind].empty}
        </Text>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((item) => (
            <MemoryRow key={item.publicId} item={item} canWrite={canWrite} />
          ))}
        </ul>
      )}
      {canWrite ? (
        <div className="flex flex-col gap-2">
          <Label htmlFor={`new-${kind}`}>{TEXTS[kind].add}</Label>
          <Textarea
            id={`new-${kind}`}
            maxLength={MEMORY_CONTENT_MAX}
            aria-describedby={`new-${kind}-hint`}
            value={draft}
            placeholder={TEXTS[kind].write}
            onChange={(event) => setDraft(event.target.value)}
          />
          <Hint id={`new-${kind}-hint`}>
            {m.characters({ count: draft.length, max: MEMORY_CONTENT_MAX })}
          </Hint>
          <div className="flex justify-end">
            <Button
              type="button"
              size="small"
              isLoading={create.isPending}
              disabled={draft.trim().length === 0}
              onClick={() => create.mutate()}
            >
              {m.add_2()}
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  )
}

function MemoryRow({ item, canWrite }: { item: MemoryItem; canWrite: boolean }) {
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(item.content)
  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: rpc.admin.agentMemory.list.key() })

  const update = useMutation({
    mutationFn: () => rpc.admin.agentMemory.update({ publicId: item.publicId, content: text }),
    onSuccess: () => {
      setEditing(false)
      toast.success(m.memory_updated())
      void invalidate()
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  const remove = useMutation({
    mutationFn: () => rpc.admin.agentMemory.delete({ publicId: item.publicId }),
    onSuccess: () => {
      toast.success(m.memory_deleted())
      void invalidate()
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  return (
    <li className="flex flex-col gap-2 rounded-md border p-3">
      {editing ? (
        <>
          <Textarea
            aria-label={m.edit_memory()}
            maxLength={MEMORY_CONTENT_MAX}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              size="small"
              variant="secondary"
              onClick={() => {
                setText(item.content)
                setEditing(false)
              }}
            >
              {m.cancel()}
            </Button>
            <Button
              type="button"
              size="small"
              isLoading={update.isPending}
              disabled={text.trim().length === 0}
              onClick={() => update.mutate()}
            >
              {m.save()}
            </Button>
          </div>
        </>
      ) : (
        <div className="flex items-start justify-between gap-3">
          <Text className="whitespace-pre-wrap">{item.content}</Text>
          {canWrite ? (
            <div className="flex shrink-0 gap-2">
              <Button
                type="button"
                size="small"
                variant="secondary"
                onClick={() => setEditing(true)}
              >
                {m.edit()}
              </Button>
              <Button
                type="button"
                size="small"
                variant="secondary"
                isLoading={remove.isPending}
                onClick={() => remove.mutate()}
              >
                {m.delete()}
              </Button>
            </div>
          ) : null}
        </div>
      )}
    </li>
  )
}
