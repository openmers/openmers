import { Alert, Badge, Heading, Skeleton, Switch, toast } from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { LinkRow, LinkRows } from "../../components/LinkRows"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { NotFound } from "../shell/NotFound"
import { PageContainer } from "../shell/PageContainer"
import { usePageTitle } from "../shell/usePageTitle"
import {
  type Audience,
  isTypeLocked,
  NOTIFICATION_GROUPS,
  NOTIFICATION_HINTS,
  NOTIFICATION_LABELS,
  type NotificationType,
} from "./notificationTypes"
import { StaffEmails } from "./StaffEmails"

const TITLES: Record<Audience, string> = {
  customer: m.customer_notifications(),
  staff: m.staff_notifications(),
}

const isAudience = (value: string): value is Audience => Object.hasOwn(TITLES, value)

/** The mails to customers or to staff, in groups; a row opens the mail, its switch turns it off. */
export function AudiencePage({ audience }: { audience: string }) {
  if (!isAudience(audience)) return <NotFound />
  return <Mails audience={audience} />
}

function Mails({ audience }: { audience: Audience }) {
  usePageTitle(TITLES[audience])
  const queryClient = useQueryClient()
  const canWrite = usePermissions().can("settings:write")
  const query = useQuery(rpc.admin.notifications.list.queryOptions())
  const update = useMutation({
    mutationFn: (input: { type: NotificationType; enabled: boolean }) =>
      rpc.admin.notifications.settings.update(input),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: rpc.admin.notifications.list.key() }),
    onError: (error) => toast.error(toApiError(error).message),
  })
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <Skeleton className="h-96 w-full" />
  const { items } = query.data

  return (
    <PageContainer className="gap-8">
      <Heading level="h1">{TITLES[audience]}</Heading>
      {audience === "staff" ? <StaffEmails /> : null}
      {NOTIFICATION_GROUPS[audience].map(({ title, types }) => (
        <section key={title} className="flex flex-col gap-3">
          <Heading level="h2">{title}</Heading>
          <LinkRows label={title}>
            {types.map((type) => {
              const rows = items.filter((item) => item.type === type)
              return (
                <LinkRow
                  key={type}
                  link={{
                    to: "/settings/notifications/$audience/$type",
                    params: { audience, type },
                  }}
                  title={NOTIFICATION_LABELS[type]}
                  hint={NOTIFICATION_HINTS[type]}
                  end={
                    <>
                      {rows.map(({ lang, templateStored }) =>
                        templateStored ? (
                          <Badge key={lang} color="green">
                            {m.customized({ lang: lang.toUpperCase() })}
                          </Badge>
                        ) : null,
                      )}
                      {isTypeLocked(type) ? null : (
                        <Switch
                          aria-label={m.enable_3({ label: NOTIFICATION_LABELS[type] })}
                          checked={rows[0]?.enabled ?? true}
                          disabled={!canWrite || update.isPending}
                          onCheckedChange={(enabled) => update.mutate({ type, enabled })}
                        />
                      )}
                    </>
                  }
                />
              )
            })}
          </LinkRows>
        </section>
      ))}
    </PageContainer>
  )
}
