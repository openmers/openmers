import {
  Alert,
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
import { formatDate, formatMoney } from "../../lib/format"
import { usePermissions } from "../../lib/permissions"
import { CreateGiftCardDialog } from "./CreateGiftCardDialog"
import { EditGiftCard } from "./EditGiftCard"
import { VoidGiftCardButton } from "./VoidGiftCardButton"

// a card runs to the end of its last day in UTC
const lastDay = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" })
const STATUS_LABELS = { active: "Unused", redeemed: "Redeemed", void: "Void" } as const

/** Gift cards: list with last four digits, create and void. The plain code only appears on create. */
export function GiftCardsPage() {
  const { can } = usePermissions()
  const canWrite = can("customers:write")
  const [q, setQ] = useState("")
  const query = useQuery({
    ...rpc.admin.giftCards.list.queryOptions({ input: { q: q.trim() || undefined } }),
    placeholderData: keepPreviousData,
  })

  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <Skeleton className="h-24 w-full" />
  const { items } = query.data

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <Heading level="h2">Gift cards</Heading>
        {canWrite ? <CreateGiftCardDialog /> : null}
      </div>
      <Input
        type="search"
        value={q}
        onChange={(event) => setQ(event.target.value)}
        placeholder="Search by code or note"
        aria-label="Search gift cards"
        className="max-w-sm"
      />
      {items.length === 0 ? (
        <Container className="px-0">
          <Text size="small" className="text-muted-foreground">
            No gift cards yet.
          </Text>
        </Container>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell>Code</TableHeaderCell>
              <TableHeaderCell className="text-right">Amount</TableHeaderCell>
              <TableHeaderCell>Status</TableHeaderCell>
              <TableHeaderCell>Note</TableHeaderCell>
              <TableHeaderCell>Expires</TableHeaderCell>
              <TableHeaderCell>Redeemed</TableHeaderCell>
              <TableHeaderCell>Created</TableHeaderCell>
              {canWrite ? <TableHeaderCell /> : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((item) => (
              <TableRow key={item.publicId}>
                <TableCell className="tabular-nums">••••{item.codeLast4}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatMoney(item.amount, item.currency)}
                </TableCell>
                <TableCell>{STATUS_LABELS[item.status]}</TableCell>
                <TableCell>{item.note ?? "—"}</TableCell>
                <TableCell>
                  {item.expiresAt === null ? "—" : lastDay.format(item.expiresAt)}
                </TableCell>
                <TableCell>
                  {item.redeemedAt === null ? "—" : formatDate(item.redeemedAt)}
                </TableCell>
                <TableCell>{formatDate(item.createdAt)}</TableCell>
                {canWrite ? (
                  <TableCell className="text-right">
                    {item.status === "active" ? (
                      <div className="flex justify-end gap-2">
                        <EditGiftCard card={item} />
                        <VoidGiftCardButton id={item.publicId} />
                      </div>
                    ) : null}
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
