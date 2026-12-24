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
import { useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { type FormEvent, useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { DeleteLocation } from "./DeleteLocation"
import { LocationDialog } from "./LocationDialog"
import { LowStockThresholdForm } from "./LowStockThresholdForm"
import { StockImportButton } from "./StockImportButton"
import type { StockLocation } from "./stockForm"

/** Settings → Stock: warehouse list plus a lookup into a variant's stock screen. */
export function StockLocationsPage() {
  const navigate = useNavigate()
  const { can } = usePermissions()
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<StockLocation | null>(null)
  const [variantId, setVariantId] = useState("")
  const query = useQuery(rpc.admin.stock.locations.list.queryOptions({ input: {} }))

  function openVariant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const id = variantId.trim()
    if (id === "") return
    void navigate({
      to: "/settings/stock/$variantPublicId",
      params: { variantPublicId: id },
    })
  }

  return (
    <Container className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <Heading level="h2">{m.stock_locations()}</Heading>
        {can("stock:write") ? (
          <Button type="button" size="small" onClick={() => setCreating(true)}>
            {m.create_location()}
          </Button>
        ) : null}
        <StockImportButton />
        <form className="ms-auto flex items-end gap-2" onSubmit={openVariant}>
          <Input
            aria-label={m.variant_id()}
            placeholder={m.variant_id()}
            value={variantId}
            onChange={(event) => setVariantId(event.target.value)}
          />
          <Button type="submit" size="small" variant="secondary">
            {m.open_variant_stock()}
          </Button>
        </form>
      </div>
      {can("settings:read") ? (
        <div>
          <LowStockThresholdForm />
        </div>
      ) : null}
      {query.error ? (
        <Alert variant="error" className="mx-6">
          {toApiError(query.error).message}
        </Alert>
      ) : !query.data ? (
        <Skeleton className="mx-6 h-24" />
      ) : query.data.length === 0 ? (
        <Text className="text-muted-foreground">{m.no_locations_yet()}</Text>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell>{m.name()}</TableHeaderCell>
              <TableHeaderCell>{m.city()}</TableHeaderCell>
              <TableHeaderCell>{m.country()}</TableHeaderCell>
              <TableHeaderCell>{m.pickup()}</TableHeaderCell>
              <TableHeaderCell>{m.active()}</TableHeaderCell>
              <TableHeaderCell>{m.priority()}</TableHeaderCell>
              <TableHeaderCell>{""}</TableHeaderCell>
            </TableRow>
          </TableHeader>
          <TableBody>
            {query.data.map((location) => (
              <TableRow key={location.publicId}>
                <TableCell>{location.name}</TableCell>
                <TableCell>{location.city ?? "-"}</TableCell>
                <TableCell>{location.countryCode ?? "-"}</TableCell>
                <TableCell>{location.pickupEnabled ? m.yes() : m.no()}</TableCell>
                <TableCell>{location.active ? m.yes() : m.no()}</TableCell>
                <TableCell>{location.channelPriority ?? "-"}</TableCell>
                <TableCell>
                  {can("stock:write") ? (
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        size="small"
                        variant="secondary"
                        onClick={() => setEditing(location)}
                      >
                        {m.edit()}
                      </Button>
                      <DeleteLocation location={location} />
                    </div>
                  ) : null}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {can("stock:write") ? (
        <>
          <LocationDialog open={creating} onOpenChange={setCreating} />
          {editing ? (
            <LocationDialog
              key={editing.publicId}
              location={editing}
              open
              onOpenChange={() => setEditing(null)}
            />
          ) : null}
        </>
      ) : null}
    </Container>
  )
}
