import { Alert, buttonVariants, Skeleton } from "@openmers/ui"
import { Mail, MessageCircle } from "@openmers/ui/icons"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { LinkRow, LinkRows } from "../../components/LinkRows"
import { EmptyCard, SettingsPage } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { messageTitle } from "./ChannelField"

/** Promotions → Message templates: messages the shop keeps to start campaigns and automations from. */
export function TemplatesPage() {
  const { can } = usePermissions()
  const query = useQuery(rpc.admin.messageTemplates.list.queryOptions())
  const items = query.data?.items ?? []
  const create = can("customers:write") ? (
    <Link to="/message-templates/new" className={buttonVariants({ size: "small" })}>
      {m.tpl_new()}
    </Link>
  ) : null
  return (
    <SettingsPage
      title={m.tpl_title()}
      hint={m.tpl_hint()}
      action={items.length > 0 && create}
      wide
    >
      {query.error ? (
        <Alert variant="error">{toApiError(query.error).message}</Alert>
      ) : !query.data ? (
        <Skeleton className="h-48 w-full" />
      ) : items.length === 0 ? (
        <EmptyCard icon={Mail} title={m.tpl_none()} description={m.tpl_none_hint()}>
          {create}
        </EmptyCard>
      ) : (
        <LinkRows>
          {items.map(({ id, name, channel, subject }) => (
            <LinkRow
              key={id}
              icon={channel === "whatsapp" ? MessageCircle : Mail}
              link={{ to: "/message-templates/$templateId", params: { templateId: id } }}
              title={name}
              hint={messageTitle({ channel, subject })}
            />
          ))}
        </LinkRows>
      )}
    </SettingsPage>
  )
}
