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
import { formatDate } from "../../lib/format"
import { usePermissions } from "../../lib/permissions"
import { statusLabel } from "../../lib/statusLabel"
import { m } from "../../paraglide/messages.js"
import { CreatePriceListDialog } from "./CreatePriceListDialog"
import { DeletePriceListDialog } from "./DeletePriceListDialog"
import { EditPriceListDialog } from "./EditPriceListDialog"
import { NoPriceVariantsSection } from "./NoPriceVariantsSection"
import type { PriceList } from "./priceForm"

function windowLabel(startsAt: number | null, endsAt: number | null): string {
  if (startsAt === null && endsAt === null) return m.always()
  return `${startsAt === null ? "—" : formatDate(startsAt)} – ${endsAt === null ? "—" : formatDate(endsAt)}`
}

/** Settings → Price lists: each list plus create, edit and delete for `prices:write`. */
export function PriceListsPage() {
  const { can } = usePermissions()
  const canWrite = can("prices:write")
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<PriceList | null>(null)
  const [deleting, setDeleting] = useState<PriceList | null>(null)
  const query = useQuery(rpc.admin.priceLists.list.queryOptions({ input: {} }))

  return (
    <Container className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <Heading level="h2">{m.price_lists_2()}</Heading>
        {canWrite ? (
          <Button type="button" size="small" onClick={() => setCreating(true)}>
            {m.create_price_list()}
          </Button>
        ) : null}
      </div>
      {query.error ? (
        <Alert variant="error" className="mx-6">
          {toApiError(query.error).message}
        </Alert>
      ) : !query.data ? (
        <Skeleton className="mx-6 h-24" />
      ) : query.data.length === 0 ? (
        <Text className="text-muted-foreground">{m.no_price_lists_yet()}</Text>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell>{m.name()}</TableHeaderCell>
              <TableHeaderCell>{m.type()}</TableHeaderCell>
              <TableHeaderCell>{m.currency()}</TableHeaderCell>
              <TableHeaderCell>{m.priority()}</TableHeaderCell>
              <TableHeaderCell>{m.includes_tax()}</TableHeaderCell>
              <TableHeaderCell>{m.window()}</TableHeaderCell>
              <TableHeaderCell>{m.status()}</TableHeaderCell>
              {canWrite ? <TableHeaderCell>{m.actions()}</TableHeaderCell> : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {query.data.map((list) => (
              <TableRow key={list.publicId}>
                <TableCell>
                  <Link
                    to="/settings/prices/$priceListId"
                    params={{ priceListId: list.publicId }}
                    className="hover:underline"
                  >
                    {list.name}
                  </Link>
                </TableCell>
                <TableCell>
                  <span className="capitalize">{statusLabel(list.type)}</span>
                  {list.customerGroups.length > 0 ? (
                    <Text size="small" className="text-muted-foreground">
                      {list.customerGroups.map((group) => group.name).join(", ")}
                    </Text>
                  ) : null}
                </TableCell>
                <TableCell>{list.currency}</TableCell>
                <TableCell className="tabular-nums">{list.priority}</TableCell>
                <TableCell>{list.includesTax ? m.yes() : m.no()}</TableCell>
                <TableCell>{windowLabel(list.startsAt, list.endsAt)}</TableCell>
                <TableCell className="capitalize">{statusLabel(list.status)}</TableCell>
                {canWrite ? (
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="small"
                        variant="secondary"
                        aria-label={m.edit_2({ name: list.name })}
                        onClick={() => setEditing(list)}
                      >
                        {m.edit()}
                      </Button>
                      {list.type === "base" ? null : (
                        <Button
                          type="button"
                          size="small"
                          variant="danger"
                          aria-label={m.delete_3({ name: list.name })}
                          onClick={() => setDeleting(list)}
                        >
                          {m.delete()}
                        </Button>
                      )}
                    </div>
                  </TableCell>
                ) : null}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <NoPriceVariantsSection
        priceListId={query.data?.find((list) => list.type === "base")?.publicId}
      />
      {canWrite ? (
        <>
          <CreatePriceListDialog open={creating} onOpenChange={setCreating} />
          {editing ? (
            <EditPriceListDialog
              key={editing.publicId}
              list={editing}
              onClose={() => setEditing(null)}
            />
          ) : null}
          {deleting ? (
            <DeletePriceListDialog
              key={deleting.publicId}
              list={deleting}
              onClose={() => setDeleting(null)}
            />
          ) : null}
        </>
      ) : null}
    </Container>
  )
}
