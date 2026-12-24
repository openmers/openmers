import {
  Alert,
  Button,
  Container,
  Heading,
  Input,
  Label,
  Skeleton,
  Text,
  toast,
} from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { getLocale } from "../../paraglide/runtime.js"

/** Settings → AI usage: today's agent token use and the channel's daily limit. */
export function AgentUsagePage() {
  const query = useQuery(rpc.admin.agent.usage.get.queryOptions())

  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <Skeleton className="h-32 w-full" />

  const { used, limit } = query.data
  return (
    <Container className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <Heading level="h2">{m.ai_usage()}</Heading>
        <Text size="small" className="text-muted-foreground">
          {m.prompt_and_completion_tokens_the_chat_agent_has()}
        </Text>
      </div>
      <section className="flex max-w-lg flex-col gap-3 squircle rounded-(--radius-card) bg-card p-4 shadow-(--elevation-card)">
        <Text>
          {limit > 0
            ? m.of_tokens_used_today({
                used: used.toLocaleString(getLocale()),
                limit: limit.toLocaleString(getLocale()),
              })
            : m.tokens_used_today_unlimited({ used: used.toLocaleString(getLocale()) })}
        </Text>
        <Text size="small" className="text-muted-foreground">
          {limit > 0
            ? m.tokens_remaining({ max: Math.max(0, limit - used).toLocaleString(getLocale()) })
            : m.no_daily_limit_is_set()}
        </Text>
        <AgentUsageLimitForm key={String(limit)} limit={limit} />
      </section>
    </Container>
  )
}

/** Empty draft must not coerce to 0 ("unlimited"); invalid input returns null. */
export function parseAgentLimit(draft: string): number | null {
  if (draft.trim() === "") return null
  const value = Number(draft)
  return Number.isInteger(value) && value >= 0 ? value : null
}

function AgentUsageLimitForm({ limit: saved }: { limit: number }) {
  const queryClient = useQueryClient()
  const { can } = usePermissions()
  const canWrite = can("settings:write")
  const [draft, setDraft] = useState(String(saved))
  const value = parseAgentLimit(draft)
  const valid = value !== null

  const save = useMutation({
    mutationFn: () => rpc.admin.agent.usage.setLimit({ limit: value ?? 0 }),
    onSuccess: (next) => {
      setDraft(String(next.limit))
      toast.success(m.daily_ai_limit_saved())
      void queryClient.invalidateQueries({ queryKey: rpc.admin.agent.usage.get.key() })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor="agent-daily-token-limit">{m.daily_token_limit_0_unlimited()}</Label>
      <Input
        id="agent-daily-token-limit"
        type="number"
        min={0}
        step={1}
        value={draft}
        disabled={!canWrite || save.isPending}
        onChange={(event) => setDraft(event.target.value)}
      />
      {!valid ? (
        <Text size="small" className="text-muted-foreground">
          {m.enter_a_whole_number_of_0_or_more()}
        </Text>
      ) : null}
      {canWrite ? (
        <div className="flex justify-end">
          <Button
            type="button"
            isLoading={save.isPending}
            disabled={!valid || value === saved}
            onClick={() => save.mutate()}
          >
            {m.save()}
          </Button>
        </div>
      ) : null}
    </div>
  )
}
