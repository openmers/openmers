import {
  Alert,
  Badge,
  Container,
  Heading,
  SkeletonCard,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Text,
} from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { formatDate } from "../../lib/format"
import { m } from "../../paraglide/messages.js"

type Entitlement = {
  publicId: string
  label: string
  downloads: number
  downloadLimit: number
  remaining: number
  expiresAt: number
  revokedAt: number | null
}

/** Digital download entitlements of one order; the card only appears when the order has any. */
export function DownloadsSection({ orderId }: { orderId: string }) {
  const query = useQuery(rpc.admin.orders.entitlements.list.queryOptions({ input: { orderId } }))
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <SkeletonCard className="h-24" />
  const items = query.data.items as Entitlement[]
  if (items.length === 0) return null

  return (
    <Container className="flex flex-col gap-2">
      <Heading level="h3">{m.downloads()}</Heading>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHeaderCell>{m.file()}</TableHeaderCell>
            <TableHeaderCell className="text-end">{m.used()}</TableHeaderCell>
            <TableHeaderCell className="text-end">{m.remaining()}</TableHeaderCell>
            <TableHeaderCell>{m.expires()}</TableHeaderCell>
            <TableHeaderCell>{m.status()}</TableHeaderCell>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((item) => (
            <TableRow key={item.publicId}>
              <TableCell>{item.label}</TableCell>
              <TableCell className="text-end">
                {item.downloads} / {item.downloadLimit}
              </TableCell>
              <TableCell className="text-end">{item.remaining}</TableCell>
              <TableCell>
                <Text size="small">{formatDate(item.expiresAt)}</Text>
              </TableCell>
              <TableCell>
                <Badge>
                  {item.revokedAt !== null
                    ? m.revoked_2()
                    : item.expiresAt <= Date.now()
                      ? m.expired_2()
                      : m.active_2()}
                </Badge>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Container>
  )
}
