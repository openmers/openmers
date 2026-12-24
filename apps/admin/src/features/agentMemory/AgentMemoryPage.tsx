import { Alert, buttonVariants, Skeleton } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { LinkRow, LinkRows } from "../../components/LinkRows"
import { EmptyCard, SettingsPage, SettingsSection } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { NotFound } from "../shell/NotFound"
import { MemoryDialog } from "./MemoryDialog"
import { isMemoryKind, MEMORY_KINDS, type MemoryItem, type MemoryKind } from "./memoryKinds"

const linkTo = (entry: string) => ({
  to: "/settings/agent-memory/$entry" as const,
  params: { entry },
})

/** Settings → Memory: what the chat agent always knows. `entry` is a saved one, or a kind to add. */
export function AgentMemoryPage({ entry }: { entry?: string }) {
  const query = useQuery(rpc.admin.agentMemory.list.queryOptions())
  const canWrite = usePermissions().can("agent:use")

  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <Skeleton className="h-96 w-full" />
  const { items } = query.data
  const item = items.find(({ publicId }) => publicId === entry)
  const kind = item?.kind ?? (entry && canWrite && isMemoryKind(entry) ? entry : undefined)
  if (entry && !kind) return <NotFound />

  return (
    <>
      {kind ? <MemoryDialog key={entry} kind={kind} item={item} canWrite={canWrite} /> : null}
      <SettingsPage
        inert={kind !== undefined}
        title={m.memory()}
        hint={m.persistent_notes_the_chat_agent_sees_in_every()}
      >
        {(Object.keys(MEMORY_KINDS) as MemoryKind[]).map((group) => (
          <MemorySection
            key={group}
            kind={group}
            items={items.filter((saved) => saved.kind === group)}
            canWrite={canWrite}
          />
        ))}
      </SettingsPage>
    </>
  )
}

function MemorySection({
  kind,
  items,
  canWrite,
}: {
  kind: MemoryKind
  items: MemoryItem[]
  canWrite: boolean
}) {
  const { title, hint, empty, add } = MEMORY_KINDS[kind]
  return (
    <SettingsSection
      title={title}
      hint={hint}
      action={
        canWrite ? (
          <Link
            {...linkTo(kind)}
            className={buttonVariants({ size: "small", variant: "secondary" })}
          >
            {add}
          </Link>
        ) : null
      }
    >
      {items.length === 0 ? (
        <EmptyCard>{empty}</EmptyCard>
      ) : (
        <LinkRows label={title}>
          {items.map(({ publicId, content }) => (
            <LinkRow key={publicId} link={linkTo(publicId)} title={content} />
          ))}
        </LinkRows>
      )}
    </SettingsSection>
  )
}
