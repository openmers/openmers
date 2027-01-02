import {
  Alert,
  buttonVariants,
  Container,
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
import { Link } from "@tanstack/react-router"
import { SettingsPage, SettingsSection } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { AdjustStockForm } from "./AdjustStockForm"
import { HeldStockForm } from "./HeldStockForm"
import { StockHistory } from "./StockHistory"
import { stockName } from "./stockForm"
import { TransferStockForm } from "./TransferStockForm"

/** Variant stock: levels per location, the forms that change them behind `stock:write`, and the history. */
export function VariantStockPage({ variantPublicId }: { variantPublicId: string }) {
  const { can } = usePermissions()
  const query = useQuery(rpc.admin.stock.levels.get.queryOptions({ input: { variantPublicId } }))

  const found = useQuery(
    rpc.admin.stock.levels.list.queryOptions({ input: { q: variantPublicId, limit: 1 } }),
  ).data?.items[0]

  const list = useQuery(rpc.admin.stock.locations.list.queryOptions({ input: {} })).data
  const locations = list ?? []
  // a level outside the list belongs to a location deleted before these units came back
  const nameOf = (id: string) =>
    locations.find((item) => item.publicId === id)?.name ?? (list ? m.deleted_location() : id)
  const movable = query.data?.some((level) => level.onHand > level.reserved)

  return (
    <SettingsPage
      title={found ? `${stockName(found)} · ${found.sku}` : m.stock_3({ variantPublicId })}
      action={
        <Link to="/stock" className={buttonVariants({ size: "small", variant: "secondary" })}>
          {m.stock_2()}
        </Link>
      }
    >
      <Container>
        {query.error ? (
          <Alert variant="error">{toApiError(query.error).message}</Alert>
        ) : !query.data ? (
          <SkeletonCard className="h-24" />
        ) : query.data.length === 0 ? (
          <Text className="text-muted-foreground">{m.no_stock_levels_for_this_variant()}</Text>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHeaderCell>{m.location()}</TableHeaderCell>
                <TableHeaderCell>{m.on_hand()}</TableHeaderCell>
                <TableHeaderCell>{m.reserved()}</TableHeaderCell>
                <TableHeaderCell>{m.safety()}</TableHeaderCell>
                <TableHeaderCell>{m.damaged()}</TableHeaderCell>
                <TableHeaderCell>{m.quality_control()}</TableHeaderCell>
                <TableHeaderCell>{m.available()}</TableHeaderCell>
                <TableHeaderCell>{m.incoming()}</TableHeaderCell>
                <TableHeaderCell>{m.shelf()}</TableHeaderCell>
              </TableRow>
            </TableHeader>
            <TableBody>
              {query.data.map((level) => (
                <TableRow key={level.location}>
                  <TableCell>{nameOf(level.location)}</TableCell>
                  <TableCell className="tabular-nums">{level.onHand}</TableCell>
                  <TableCell className="tabular-nums">{level.reserved}</TableCell>
                  <TableCell className="tabular-nums">{level.safety}</TableCell>
                  <TableCell className="tabular-nums">{level.damaged}</TableCell>
                  <TableCell className="tabular-nums">{level.quality}</TableCell>
                  <TableCell className="tabular-nums">{level.available}</TableCell>
                  <TableCell className="tabular-nums">{level.incoming}</TableCell>
                  <TableCell>{level.bin ?? "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Container>
      {can("stock:write") && query.data && query.data.length > 0 ? (
        <SettingsSection title={m.adjust_stock()}>
          <Container>
            <AdjustStockForm
              variantPublicId={variantPublicId}
              levels={query.data}
              nameOf={nameOf}
            />
          </Container>
        </SettingsSection>
      ) : null}
      {can("stock:write") && query.data && query.data.length > 0 ? (
        <SettingsSection title={m.held_stock_and_shelf()}>
          <Container>
            <HeldStockForm variantPublicId={variantPublicId} levels={query.data} nameOf={nameOf} />
          </Container>
        </SettingsSection>
      ) : null}
      {can("stock:write") && query.data && movable && locations.length > 1 ? (
        <SettingsSection title={m.move_stock()}>
          <Container>
            <TransferStockForm
              variantPublicId={variantPublicId}
              levels={query.data}
              locations={locations}
            />
          </Container>
        </SettingsSection>
      ) : null}
      <StockHistory variantPublicId={variantPublicId} levels={query.data ?? []} nameOf={nameOf} />
    </SettingsPage>
  )
}
