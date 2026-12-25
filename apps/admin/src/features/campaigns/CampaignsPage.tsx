import {
  Alert,
  Button,
  Container,
  Heading,
  Input,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Text,
} from "@openmers/ui"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { ScheduledBadge } from "../../components/ScheduledBadge"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { formatDate } from "../../lib/format"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { DeleteButton, DuplicateButton, StopButton, TestButton } from "./CampaignActions"
import { CampaignForm } from "./CampaignForm"
import type { MailTemplate } from "./mailTemplates"
import { QueueButton } from "./QueueButton"
import { TemplatePicker } from "./TemplatePicker"

export type Campaign = {
  publicId: string
  name: string
  subject: string
  body: string
  status: "draft" | "scheduled" | "queued" | "sent" | "stopped"
  group: { id: string; name: string | null } | null
  scheduledAt: number | null
  recipientCount: number
  pendingCount: number
  sentCount: number
  skippedCount: number
  failedCount: number
  createdAt: number
  updatedAt: number
}

const STATUS = {
  draft: m.draft(),
  scheduled: m.scheduled(),
  queued: m.sending(),
  sent: m.sent(),
  stopped: m.stopped(),
} as const

function audience({ group }: Campaign): string {
  if (!group) return m.all_e_mail_subscribers()
  return group.name ?? m.a_deleted_group()
}

function delivery(item: Campaign): string {
  if (item.status === "draft" || item.status === "scheduled") return "—"
  const parts = [m.sent_2({ sentCount: item.sentCount })]
  if (item.pendingCount) parts.push(m.waiting_2({ pendingCount: item.pendingCount }))
  if (item.skippedCount) parts.push(m.skipped_2({ skippedCount: item.skippedCount }))
  if (item.failedCount) parts.push(m.failed({ failedCount: item.failedCount }))
  return parts.join(" · ")
}

/**
 * Marketing e-mail campaigns of the shop: written as drafts, tried on oneself, then sent. With a
 * `group` it opens on a new one for that customer group.
 */
export function CampaignsPage({ group }: { group?: string }) {
  const { can } = usePermissions()
  const canWrite = can("customers:write")
  const [q, setQ] = useState("")
  const query = useQuery({
    ...rpc.admin.campaigns.list.queryOptions({ input: { q: q.trim() || undefined } }),
    placeholderData: keepPreviousData,
    // counts move while one is on its way
    refetchInterval: ({ state }) =>
      state.data?.items.some((item) => item.status === "queued" || item.status === "scheduled")
        ? 15_000
        : false,
  })
  const [editing, setEditing] = useState<Campaign | null | undefined>(
    group && canWrite ? null : undefined,
  )
  const [template, setTemplate] = useState<MailTemplate>()

  if (editing !== undefined) {
    const close = () => {
      setEditing(undefined)
      setTemplate(undefined)
    }
    if (!editing && !template) return <TemplatePicker onPick={setTemplate} onCancel={close} />
    return <CampaignForm campaign={editing} template={template} group={group} onClose={close} />
  }
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <Skeleton className="h-24 w-full" />
  const { items } = query.data

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <Heading level="h2">{m.e_mail_campaigns()}</Heading>
          <Text size="small" className="text-muted-foreground">
            {m.news_and_offers_for_the_customers_who_agreed()}
          </Text>
        </div>
        {canWrite ? (
          <Button size="small" variant="secondary" onClick={() => setEditing(null)}>
            {m.new_campaign()}
          </Button>
        ) : null}
      </div>
      <Input
        type="search"
        value={q}
        onChange={(event) => setQ(event.target.value)}
        placeholder={m.search_by_name_or_subject()}
        aria-label={m.search_campaigns()}
        className="max-w-sm"
      />
      {items.length === 0 ? (
        <Container>
          <Text size="small" className="text-muted-foreground">
            {m.no_campaigns_yet()}
          </Text>
        </Container>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell>{m.name()}</TableHeaderCell>
              <TableHeaderCell>{m.subject()}</TableHeaderCell>
              <TableHeaderCell>{m.to()}</TableHeaderCell>
              <TableHeaderCell>{m.status()}</TableHeaderCell>
              <TableHeaderCell className="text-end">{m.recipients()}</TableHeaderCell>
              <TableHeaderCell>{m.delivery()}</TableHeaderCell>
              <TableHeaderCell>{m.updated()}</TableHeaderCell>
              {canWrite ? <TableHeaderCell /> : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((item) => (
              <TableRow key={item.publicId}>
                <TableCell>{item.name}</TableCell>
                <TableCell>{item.subject}</TableCell>
                <TableCell>{audience(item)}</TableCell>
                <TableCell>
                  {item.status === "scheduled" && item.scheduledAt ? (
                    <ScheduledBadge at={item.scheduledAt} />
                  ) : (
                    STATUS[item.status]
                  )}
                </TableCell>
                <TableCell className="text-end tabular-nums">{item.recipientCount}</TableCell>
                <TableCell className="text-xs tabular-nums text-muted-foreground">
                  {delivery(item)}
                </TableCell>
                <TableCell>{formatDate(item.updatedAt)}</TableCell>
                {canWrite ? (
                  <TableCell className="flex justify-end gap-2">
                    {item.status === "draft" ? (
                      <>
                        <Button
                          type="button"
                          size="small"
                          variant="secondary"
                          onClick={() => setEditing(item)}
                        >
                          {m.edit()}
                        </Button>
                        <TestButton campaign={item} />
                        <QueueButton campaign={item} />
                        <DeleteButton campaign={item} />
                      </>
                    ) : null}
                    {item.status === "queued" || item.status === "scheduled" ? (
                      <StopButton campaign={item} />
                    ) : null}
                    <DuplicateButton campaign={item} />
                  </TableCell>
                ) : null}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  )
}
