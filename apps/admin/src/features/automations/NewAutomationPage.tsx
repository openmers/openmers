import { Alert, Button, cn, Skeleton, Text, toast } from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Link, useNavigate } from "@tanstack/react-router"
import { rowCardClass } from "../../components/LinkRows"
import { SettingsPage, SettingsSection } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { getLocale } from "../../paraglide/runtime.js"
import { NotFound } from "../shell/NotFound"
import { AutomationTemplatePage } from "./AutomationTemplatePage"
import { emptyMessage } from "./emptyMessage"
import { TRIGGER_ORDER, TRIGGERS, type Trigger } from "./triggers"

const CATEGORIES = [
  { key: "recover", title: m.aut_recover() },
  { key: "welcome", title: m.aut_welcome() },
  { key: "purchase", title: m.aut_purchase() },
  { key: "appreciation", title: m.aut_appreciation() },
] as const

const cardClass = cn(
  rowCardClass,
  "flex flex-col gap-2 p-4 text-start outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring",
)

/** Ready automations to start from, or an empty one for something a customer does. */
export function NewAutomationPage({ template: chosen }: { template?: string }) {
  const canWrite = usePermissions().can("customers:write")
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const templates = useQuery(
    rpc.admin.automations.templates.queryOptions({ input: { lang: getLocale() } }),
  )
  const create = useMutation({
    mutationFn: (input: Parameters<typeof rpc.admin.automations.create>[0]) =>
      rpc.admin.automations.create(input),
    onSuccess: async ({ id }) => {
      void queryClient.invalidateQueries({ queryKey: rpc.admin.automations.key() })
      await navigate({ to: "/automations/$automationId", params: { automationId: id } })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  if (!canWrite) return <NotFound />
  if (templates.error) return <Alert variant="error">{toApiError(templates.error).message}</Alert>
  if (!templates.data) return <Skeleton className="h-96 w-full" />
  const { items } = templates.data
  const template = items.find(({ key }) => key === chosen)
  if (template)
    return (
      <AutomationTemplatePage
        template={template}
        busy={create.isPending}
        onUse={() => create.mutate({ template: template.key, name: template.name })}
      />
    )

  const startEmpty = (trigger: Trigger) =>
    create.mutate({ name: TRIGGERS[trigger].label, trigger, messages: [emptyMessage(true)] })
  return (
    <SettingsPage title={m.aut_new()} hint={m.aut_new_hint()} wide>
      {CATEGORIES.map(({ key, title }) => (
        <SettingsSection key={key} title={title}>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {items
              .filter(({ category }) => category === key)
              .map(({ key: one, name, about, trigger }) => {
                const { icon: Icon } = TRIGGERS[trigger]
                return (
                  <Link
                    key={one}
                    to="/automations/new"
                    search={{ template: one }}
                    className={cardClass}
                  >
                    <Icon aria-hidden="true" className="size-5 text-muted-foreground" />
                    <Text size="small" weight="plus">
                      {name}
                    </Text>
                    <Text size="small" className="text-muted-foreground">
                      {about}
                    </Text>
                  </Link>
                )
              })}
          </div>
        </SettingsSection>
      ))}
      <SettingsSection title={m.aut_from_scratch()} hint={m.aut_from_scratch_hint()}>
        <div className="flex flex-wrap gap-2">
          {TRIGGER_ORDER.map((trigger) => {
            const { icon: Icon, label } = TRIGGERS[trigger]
            return (
              <Button
                key={trigger}
                type="button"
                variant="secondary"
                disabled={create.isPending}
                onClick={() => startEmpty(trigger)}
              >
                <Icon aria-hidden="true" />
                {label}
              </Button>
            )
          })}
        </div>
      </SettingsSection>
    </SettingsPage>
  )
}
