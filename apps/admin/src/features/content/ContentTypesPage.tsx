import {
  Alert,
  Button,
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
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { ContentTypeDialog } from "./ContentTypeDialog"

/** Content the shop makes up itself, such as size charts or designers. */
export function ContentTypesPage() {
  const canWrite = usePermissions().canGlobal("pages:write")
  const [open, setOpen] = useState(false)
  const query = useQuery(rpc.admin.contentTypes.list.queryOptions())
  return (
    <Container className="flex flex-col gap-3 px-0">
      <div className="flex items-center justify-between gap-4 px-6">
        <div className="flex flex-col gap-1">
          <Heading level="h2">Content types</Heading>
          <Text size="small" className="text-muted-foreground">
            Content you write once and show in many places, such as size charts. A custom field that
            points at an entry shows it in the shop.
          </Text>
        </div>
        {canWrite ? (
          <Button size="small" variant="secondary" onClick={() => setOpen(true)}>
            New content type
          </Button>
        ) : null}
      </div>
      {query.error ? (
        <Alert variant="error" className="mx-6">
          {toApiError(query.error).message}
        </Alert>
      ) : !query.data ? (
        <Skeleton className="mx-6 h-24" />
      ) : query.data.items.length === 0 ? (
        <Text size="small" className="px-6 text-muted-foreground">
          No content types yet.
        </Text>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell>Name</TableHeaderCell>
              <TableHeaderCell>Handle</TableHeaderCell>
              <TableHeaderCell>Entries</TableHeaderCell>
            </TableRow>
          </TableHeader>
          <TableBody>
            {query.data.items.map((type) => (
              <TableRow key={type.id}>
                <TableCell>
                  <Link
                    to="/content/$typeId"
                    params={{ typeId: type.id }}
                    className="hover:underline"
                  >
                    {type.name}
                  </Link>
                </TableCell>
                <TableCell className="font-mono text-muted-foreground">{type.handle}</TableCell>
                <TableCell>{type.entries}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <ContentTypeDialog open={open} onClose={() => setOpen(false)} />
    </Container>
  )
}
