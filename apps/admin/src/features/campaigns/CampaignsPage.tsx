import {
  Alert,
  buttonVariants,
  Container,
  Heading,
  Input,
  SkeletonCard,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Text,
} from "@openmers/ui"
import { Plus } from "@openmers/ui/icons"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { useState } from "react"
import { ScheduledBadge } from "../../components/ScheduledBadge"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { formatDate } from "../../lib/format"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { messageTitle } from "../messages/ChannelField"
import { allOf } from "./AudienceField"

export type Campaign = Awaited<ReturnType<typeof rpc.admin.campaigns.get>>

export const STATUS = {
  draft: m.draft(),
  scheduled: m.scheduled(),
  queued: m.sending(),
  sent: m.sent(),
  stopped: m.stopped(),
} as const

function audience({ group, channel }: Campaign): string {
  if (!group) return allOf(channel)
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

/** Marketing e-mail campaigns of the shop: written as drafts, tried on oneself, then sent. */
export function CampaignsPage() {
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
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <SkeletonCard className="h-24" />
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
          <Link
            to="/campaigns/new"
            className={buttonVariants({ size: "small", variant: "secondary" })}
          >
            <Plus aria-hidden />
            {m.new_campaign()}
          </Link>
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
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((item) => (
              <TableRow key={item.publicId}>
                <TableCell>
                  <Link
                    to="/campaigns/$campaignId"
                    params={{ campaignId: item.publicId }}
                    className="font-medium hover:underline"
                  >
                    {item.name}
                  </Link>
                </TableCell>
                <TableCell>{messageTitle(item)}</TableCell>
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
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  )
}
