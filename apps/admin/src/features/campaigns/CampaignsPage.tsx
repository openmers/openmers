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
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { formatDate } from "../../lib/format"
import { usePermissions } from "../../lib/permissions"
import { DeleteButton, DuplicateButton, StopButton, TestButton } from "./CampaignActions"
import { CampaignForm } from "./CampaignForm"
import { QueueButton } from "./QueueButton"

export type Campaign = {
  publicId: string
  name: string
  subject: string
  body: string
  status: "draft" | "queued" | "sent" | "stopped"
  recipientCount: number
  pendingCount: number
  sentCount: number
  skippedCount: number
  failedCount: number
  createdAt: number
  updatedAt: number
}

const STATUS = { draft: "Draft", queued: "Sending", sent: "Sent", stopped: "Stopped" } as const

function delivery(item: Campaign): string {
  if (item.status === "draft") return "—"
  const parts = [`${item.sentCount} sent`]
  if (item.pendingCount) parts.push(`${item.pendingCount} waiting`)
  if (item.skippedCount) parts.push(`${item.skippedCount} skipped`)
  if (item.failedCount) parts.push(`${item.failedCount} failed`)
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
      state.data?.items.some((item) => item.status === "queued") ? 15_000 : false,
  })
  const [editing, setEditing] = useState<Campaign | null | undefined>(undefined)

  if (editing !== undefined) {
    return <CampaignForm campaign={editing} onClose={() => setEditing(undefined)} />
  }
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <Skeleton className="h-24 w-full" />
  const { items } = query.data

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <Heading level="h2">E-mail campaigns</Heading>
          <Text size="small" className="text-muted-foreground">
            News and offers for the customers who agreed to marketing e-mail.
          </Text>
        </div>
        {canWrite ? (
          <Button size="small" variant="secondary" onClick={() => setEditing(null)}>
            New campaign
          </Button>
        ) : null}
      </div>
      <Input
        type="search"
        value={q}
        onChange={(event) => setQ(event.target.value)}
        placeholder="Search by name or subject"
        aria-label="Search campaigns"
        className="max-w-sm"
      />
      {items.length === 0 ? (
        <Container>
          <Text size="small" className="text-muted-foreground">
            No campaigns yet.
          </Text>
        </Container>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell>Name</TableHeaderCell>
              <TableHeaderCell>Subject</TableHeaderCell>
              <TableHeaderCell>Status</TableHeaderCell>
              <TableHeaderCell className="text-right">Recipients</TableHeaderCell>
              <TableHeaderCell>Delivery</TableHeaderCell>
              <TableHeaderCell>Updated</TableHeaderCell>
              {canWrite ? <TableHeaderCell /> : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((item) => (
              <TableRow key={item.publicId}>
                <TableCell>{item.name}</TableCell>
                <TableCell>{item.subject}</TableCell>
                <TableCell>{STATUS[item.status]}</TableCell>
                <TableCell className="text-right tabular-nums">{item.recipientCount}</TableCell>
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
                          Edit
                        </Button>
                        <TestButton campaign={item} />
                        <QueueButton campaign={item} />
                        <DeleteButton campaign={item} />
                      </>
                    ) : null}
                    {item.status === "queued" ? <StopButton campaign={item} /> : null}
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
