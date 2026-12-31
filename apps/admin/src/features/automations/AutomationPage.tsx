import {
  Alert,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  IconButton,
  prompt,
  SkeletonPage,
  Text,
  toast,
} from "@openmers/ui"
import { Copy, Ellipsis, Plus, Trash2 } from "@openmers/ui/icons"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { SettingsPage, SettingsSection } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { usePageTitle } from "../shell/usePageTitle"
import { AutomationDetails } from "./AutomationDetails"
import { OnBadge } from "./AutomationsPage"
import { emptyMessage } from "./emptyMessage"
import { FiguresBar } from "./FiguresBar"
import { MessageRows } from "./MessageRows"
import { type Automation, TRIGGERS } from "./triggers"

type Patch = Omit<Parameters<typeof rpc.admin.automations.update>[0], "id">

/** Saves a part of one automation and keeps every page that shows it up to date. */
export function useAutomationUpdate(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (patch: Patch) => rpc.admin.automations.update({ id, ...patch }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: rpc.admin.automations.key() }),
    onError: (error) => toast.error(toApiError(error).message),
  })
}

export function AutomationPage({ id }: { id: string }) {
  const query = useQuery(rpc.admin.automations.get.queryOptions({ input: { id } }))
  usePageTitle(query.data?.name)
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <SkeletonPage />
  return <Loaded automation={query.data} />
}

/** One automation: what starts it, its messages in their order and what each brought. */
function Loaded({ automation }: { automation: Automation }) {
  const { id, name, trigger, enabled, messages, figures } = automation
  const canWrite = usePermissions().can("customers:write")
  const navigate = useNavigate()
  const update = useAutomationUpdate(id)
  async function add() {
    const saved = await update
      .mutateAsync({ messages: [...messages, emptyMessage(false)] })
      .catch(() => null)
    const added = saved?.messages.at(-1)
    if (!added) return
    const params = { automationId: id, messageId: added.id }
    await navigate({ to: "/automations/$automationId/$messageId", params })
  }
  return (
    <SettingsPage
      title={name}
      hint={
        <span className="flex flex-wrap items-center gap-2">
          <OnBadge on={enabled} />
          {m.aut_starts_when({ trigger: TRIGGERS[trigger].label })}
        </span>
      }
      wide
      action={
        canWrite ? (
          <>
            <MoreActions automation={automation} />
            <Button
              type="button"
              variant={enabled ? "secondary" : "primary"}
              isLoading={update.isPending}
              onClick={() => update.mutate({ enabled: !enabled })}
            >
              {enabled ? m.aut_turn_off() : m.aut_turn_on()}
            </Button>
          </>
        ) : null
      }
    >
      <div className="flex flex-col gap-2">
        <Text size="small" className="text-muted-foreground">
          {m.last_30_days()}
        </Text>
        <FiguresBar figures={figures} />
      </div>
      <SettingsSection
        title={m.aut_messages_title()}
        hint={m.aut_messages_hint()}
        action={
          canWrite && messages.length < 10 ? (
            <Button type="button" size="small" variant="secondary" onClick={() => void add()}>
              <Plus aria-hidden="true" />
              {m.aut_add_message()}
            </Button>
          ) : null
        }
      >
        <MessageRows automation={automation} canWrite={canWrite} update={update} />
      </SettingsSection>
      {canWrite ? <AutomationDetails key={name} automation={automation} update={update} /> : null}
    </SettingsPage>
  )
}

function MoreActions({ automation: { id, name } }: { automation: Automation }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: rpc.admin.automations.list.key() })
  const onError = (error: unknown) => toast.error(toApiError(error).message)
  const duplicate = useMutation({
    mutationFn: () => rpc.admin.automations.duplicate({ id }),
    onSuccess: async (copy) => {
      void refresh()
      toast.success(m.aut_copied())
      await navigate({ to: "/automations/$automationId", params: { automationId: copy.id } })
    },
    onError,
  })
  const remove = useMutation({
    mutationFn: () => rpc.admin.automations.delete({ id }),
    onSuccess: async () => {
      toast.success(m.aut_deleted())
      await navigate({ to: "/automations" })
      void refresh()
    },
    onError,
  })
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <IconButton type="button" aria-label={m.actions()}>
          <Ellipsis />
        </IconButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => duplicate.mutate()}>
          <Copy aria-hidden />
          {m.duplicate()}
        </DropdownMenuItem>
        <DropdownMenuItem
          className="text-destructive"
          onSelect={async () => {
            const title = m.delete_2({ name })
            const description = m.aut_delete_hint()
            if (await prompt({ title, description, confirmText: m.delete() })) remove.mutate()
          }}
        >
          <Trash2 aria-hidden />
          {m.delete()}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
