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

/** Every channel; a store has few, so no pagination. */
export function ChannelsPage() {
  const query = useQuery(rpc.admin.channels.list.queryOptions())
  return (
    <Container className="flex flex-col gap-3 px-0">
      <Heading level="h2" className="px-6">
        Channels
      </Heading>
      {query.error ? (
        <Alert variant="error" className="mx-6">
          {toApiError(query.error).message}
        </Alert>
      ) : !query.data ? (
        <Skeleton className="mx-6 h-24" />
      ) : query.data.length === 0 ? (
        <Text size="small" className="px-6 text-muted-foreground">
          No channels yet.
        </Text>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell>Name</TableHeaderCell>
              <TableHeaderCell>Code</TableHeaderCell>
              <TableHeaderCell>Currency</TableHeaderCell>
              <TableHeaderCell>Language</TableHeaderCell>
            </TableRow>
          </TableHeader>
          <TableBody>
            {query.data.map((channel) => (
              <TableRow key={channel.id}>
                <TableCell>
                  <Link
                    to="/settings/channels/$channelId"
                    params={{ channelId: channel.id }}
                    className="txt-compact-small-plus hover:underline"
                  >
                    {channel.statementName ?? channel.code}
                  </Link>
                  {channel.isDefault ? (
                    <Badge size="2xsmall" className="ml-2">
                      Default
                    </Badge>
                  ) : null}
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
