import {
  Alert,
  Button,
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
import { Plus } from "@openmers/ui/icons"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { ContentTypeDialog } from "./ContentTypeDialog"

/** Content the shop makes up itself, such as size charts or designers. */
export function ContentTypesPage() {
  const canWrite = usePermissions().canGlobal("pages:write")
  const [open, setOpen] = useState(false)
  const query = useQuery(rpc.admin.contentTypes.list.queryOptions())
  return (
    <Container className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <Heading level="h2">{m.content_types()}</Heading>
          <Text size="small" className="text-muted-foreground">
            {m.content_you_write_once_and_show_in_many()}
          </Text>
        </div>
        {canWrite ? (
          <Button size="small" variant="secondary" onClick={() => setOpen(true)}>
            <Plus aria-hidden />
            {m.new_content_type()}
          </Button>
        ) : null}
      </div>
      {query.error ? (
        <Alert variant="error" className="mx-6">
          {toApiError(query.error).message}
        </Alert>
      ) : !query.data ? (
        <SkeletonCard className="mx-6 h-24" />
      ) : query.data.items.length === 0 ? (
        <Text size="small" className="text-muted-foreground">
          {m.no_content_types_yet()}
        </Text>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell>{m.name()}</TableHeaderCell>
              <TableHeaderCell>{m.handle()}</TableHeaderCell>
              <TableHeaderCell>{m.entries()}</TableHeaderCell>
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
