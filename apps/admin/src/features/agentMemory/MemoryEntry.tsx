import { Button, Hint, Label, Textarea, toast } from "@openmers/ui"
import { Trash2 } from "@openmers/ui/icons"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { SettingsForm } from "../../components/SettingsForm"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { MEMORY_KINDS, type MemoryItem, type MemoryKind } from "./memoryKinds"

/** Mirrors memoryContentSchema max(500) in packages/contract/src/admin/agentMemory.ts. */
const MEMORY_CONTENT_MAX = 500

type Props = { kind: MemoryKind; item?: MemoryItem; canWrite: boolean }

/** Adds one thing to the agent's memory, or changes or deletes a saved one. */
export function MemoryEntry({ kind, item, canWrite }: Props) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [content, setContent] = useState(item?.content ?? "")

  const finish = (message: string) => {
    toast.success(message)
    void queryClient.invalidateQueries({ queryKey: rpc.admin.agentMemory.list.key() })
    void navigate({ to: "/settings/agent-memory", ignoreBlocker: true })
  }
  const onError = (error: unknown) => toast.error(toApiError(error).message)
  const save = useMutation({
    mutationFn: async () => {
      if (item) await rpc.admin.agentMemory.update({ publicId: item.publicId, content })
      else await rpc.admin.agentMemory.create({ kind, content })
    },
    onSuccess: () => finish(item ? m.memory_updated() : m.memory_saved()),
    onError,
  })
  const remove = useMutation({
    mutationFn: (publicId: string) => rpc.admin.agentMemory.delete({ publicId }),
    onSuccess: () => finish(m.memory_deleted()),
    onError,
  })

  return (
    <SettingsForm
      title={item ? m.edit_memory() : MEMORY_KINDS[kind].add}
      closeTo="/settings/agent-memory"
      canSave={canWrite}
      dirty={content.trim() !== "" && content !== item?.content}
      isPending={save.isPending || remove.isPending}
      onSave={() => save.mutate()}
      extra={
        item ? (
          <Button type="button" variant="danger" onClick={() => remove.mutate(item.publicId)}>
            <Trash2 aria-hidden />
            {m.delete()}
          </Button>
        ) : null
      }
    >
      <div className="flex flex-col gap-1">
        <Label htmlFor="memory-content">{m.what_should_the_agent_remember()}</Label>
        <Textarea
          id="memory-content"
          rows={5}
          maxLength={MEMORY_CONTENT_MAX}
          aria-describedby="memory-content-hint"
          placeholder={MEMORY_KINDS[kind].write}
          value={content}
          onChange={(event) => setContent(event.target.value)}
        />
        <Hint id="memory-content-hint">
          {m.characters({ count: content.length, max: MEMORY_CONTENT_MAX })}
        </Hint>
      </div>
    </SettingsForm>
  )
}
