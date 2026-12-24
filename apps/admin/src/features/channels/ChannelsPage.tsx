import {
  Alert,
  Badge,
  Container,
  Heading,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Text,
} from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"

/** Every channel; a store has few, so no pagination. */
export function ChannelsPage() {
  const query = useQuery(rpc.admin.channels.list.queryOptions())
  return (
    <Container className="flex flex-col gap-3">
      <Heading level="h2">{m.channels()}</Heading>
      {query.error ? (
        <Alert variant="error" className="mx-6">
          {toApiError(query.error).message}
        </Alert>
      ) : !query.data ? (
        <Skeleton className="mx-6 h-24" />
      ) : query.data.length === 0 ? (
        <Text size="small" className="text-muted-foreground">
          {m.no_channels_yet()}
        </Text>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell>{m.name()}</TableHeaderCell>
              <TableHeaderCell>{m.code()}</TableHeaderCell>
              <TableHeaderCell>{m.currency()}</TableHeaderCell>
              <TableHeaderCell>{m.language()}</TableHeaderCell>
            </TableRow>
          </TableHeader>
          <TableBody>
            {query.data.map((channel) => (
              <TableRow key={channel.id}>
                <TableCell>
                  <Link
                    to="/settings/channels/$channelId"
                    params={{ channelId: channel.id }}
                    className="text-sm font-medium hover:underline"
                  >
                    {channel.statementName ?? channel.code}
                  </Link>
                  {channel.isDefault ? <Badge className="ms-2">{m.default()}</Badge> : null}
                </TableCell>
                <TableCell>{channel.code}</TableCell>
                <TableCell>{channel.defaultCurrency}</TableCell>
                <TableCell>{channel.defaultLang}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Container>
  )
}
