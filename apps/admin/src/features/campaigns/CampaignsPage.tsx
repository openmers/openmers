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
import { CampaignDialog } from "./CampaignDialog"
import { DuplicateButton, QueueButton } from "./CampaignDialogs"

export type Campaign = {
  publicId: string
  name: string
  subject: string
  body: string
  status: "draft" | "queued" | "sent"
  recipientCount: number
  pendingCount: number
  sentCount: number
  failedCount: number
  createdAt: number
  updatedAt: number
}

/** Marketing email campaigns: draft list, create/edit dialog and an approval-style queue confirm. */
export function CampaignsPage() {
  const { can } = usePermissions()
  const canWrite = can("customers:write")
  const [q, setQ] = useState("")
  const query = useQuery({
    ...rpc.admin.campaigns.list.queryOptions({ input: { q: q.trim() || undefined } }),
    placeholderData: keepPreviousData,
  })
  const [editing, setEditing] = useState<Campaign | null | undefined>(undefined)

  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <Skeleton className="h-24 w-full" />
  const { items } = query.data

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <Heading level="h2">Campaigns</Heading>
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
                <TableCell className="capitalize">{item.status}</TableCell>
                <TableCell className="text-right tabular-nums">{item.recipientCount}</TableCell>
                <TableCell className="text-xs tabular-nums text-muted-foreground">
                  {item.status === "queued"
                    ? `${item.pendingCount} pending · ${item.sentCount} sent · ${item.failedCount} failed`
                    : "—"}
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
                        <QueueButton campaign={item} />
                      </>
                    ) : null}
                    <DuplicateButton campaign={item} />
                  </TableCell>
                ) : null}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {editing !== undefined ? (
        <CampaignDialog campaign={editing} onClose={() => setEditing(undefined)} />
      ) : null}
    </div>
  )
}
