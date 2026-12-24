import {
  Alert,
  Button,
  Container,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  toast,
} from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect, useState } from "react"
import { EmptyCard, SettingsPage, SettingsSection, SwitchRow } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { useCursorPages } from "../../lib/useCursorPages"
import { m } from "../../paraglide/messages.js"

const DEMAND_PAGE_SIZE = 50

/** Settings → Back in stock: the store-wide on/off flag and how many shoppers wait per variant. */
export function BackInStockSettingsPage() {
  const queryClient = useQueryClient()
  const { can } = usePermissions()
  const query = useQuery(rpc.admin.backInStock.settings.get.queryOptions())
  const save = useMutation({
    mutationFn: (enabled: boolean) => rpc.admin.backInStock.settings.update({ enabled }),
    onSuccess: () => {
      toast.success(m.back_in_stock_setting_saved())
      return queryClient.invalidateQueries({ queryKey: rpc.admin.backInStock.settings.get.key() })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <Skeleton className="h-32 w-full" />

  return (
    <SettingsPage title={m.back_in_stock()}>
      <Container>
        <SwitchRow
          label={m.enable_back_in_stock_alerts()}
          hint={m.lets_shoppers_leave_their_e_mail_on_an()}
          checked={save.isPending ? save.variables : query.data.enabled}
          disabled={!can("settings:write") || save.isPending}
          onChange={(enabled) => save.mutate(enabled)}
        />
      </Container>
      {can("stock:read") ? (
        <SettingsSection title={m.waiting_shoppers()}>
          <BackInStockDemand />
        </SettingsSection>
      ) : null}
    </SettingsPage>
  )
}

/** Variants with the most pending sign-ups in the current channel; addresses never reach the admin. */
function BackInStockDemand() {
  const pages = useCursorPages(DEMAND_PAGE_SIZE)
  const [items, setItems] = useState<
    { variantId: string; productId: string; sku: string; name: string; waiting: number }[]
  >([])
  const query = useQuery(
    rpc.admin.backInStock.subscriptions.demand.queryOptions({
      input: { cursor: pages.cursor, limit: DEMAND_PAGE_SIZE },
    }),
  )

  useEffect(() => {
    if (!query.data) return
    setItems((current) => {
      const known = new Set(current.map((item) => item.variantId))
      const added = query.data.items.filter((item) => !known.has(item.variantId))
      return added.length > 0 ? [...current, ...added] : current
    })
  }, [query.data])

  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <Skeleton className="h-24 w-full" />

  const nextCursor = query.data.nextCursor
  const loadMore = () => {
    if (!nextCursor) return
    pages.pagination(nextCursor).onPaginationChange({ pageIndex: Number.MAX_SAFE_INTEGER })
  }

  return (
    <>
      {items.length === 0 ? (
        <EmptyCard>{m.no_one_is_waiting_for_a_restock()}</EmptyCard>
      ) : (
        <Container className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHeaderCell>{m.product()}</TableHeaderCell>
                <TableHeaderCell>{m.sku()}</TableHeaderCell>
                <TableHeaderCell className="text-end">{m.waiting()}</TableHeaderCell>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((item) => (
                <TableRow key={item.variantId}>
                  <TableCell>{item.name}</TableCell>
                  <TableCell>{item.sku}</TableCell>
                  <TableCell className="text-end tabular-nums">{item.waiting}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Container>
      )}
      {nextCursor ? (
        <Button
          type="button"
          size="small"
          variant="secondary"
          className="self-start"
          onClick={loadMore}
        >
          {m.load_more()}
        </Button>
      ) : null}
    </>
  )
}
