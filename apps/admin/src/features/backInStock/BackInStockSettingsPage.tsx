import {
  Alert,
  Button,
  Container,
  Heading,
  Skeleton,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Text,
  toast,
} from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect, useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { useCursorPages } from "../../lib/useCursorPages"
import { m } from "../../paraglide/messages.js"

const DEMAND_PAGE_SIZE = 50

/** Settings → Back in stock: the store-wide on/off flag and how many shoppers wait per variant. */
export function BackInStockSettingsPage() {
  const query = useQuery(rpc.admin.backInStock.settings.get.queryOptions())
  const { can } = usePermissions()

  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <Skeleton className="h-32 w-full" />

  return (
    <Container className="flex flex-col gap-4">
      <Heading level="h2">{m.back_in_stock()}</Heading>
      {/* Keyed by the saved value so a reload restarts the switch from the server copy. */}
      <BackInStockSettingsForm key={String(query.data.enabled)} enabled={query.data.enabled} />
      {can("stock:read") ? <BackInStockDemand /> : null}
    </Container>
  )
}

function BackInStockSettingsForm({ enabled: saved }: { enabled: boolean }) {
  const queryClient = useQueryClient()
  const { can } = usePermissions()
  const canWrite = can("settings:write")
  const [enabled, setEnabled] = useState(saved)

  const save = useMutation({
    mutationFn: () => rpc.admin.backInStock.settings.update({ enabled }),
    onSuccess: () => {
      toast.success(m.back_in_stock_setting_saved())
      void queryClient.invalidateQueries({ queryKey: rpc.admin.backInStock.settings.get.key() })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  return (
    <div className="flex max-w-lg flex-col gap-3">
      <div className="flex items-center gap-2">
        <Switch
          aria-label={m.enable_back_in_stock_alerts()}
          checked={enabled}
          disabled={!canWrite || save.isPending}
          onCheckedChange={setEnabled}
        />
        <Text size="small">{m.enable_back_in_stock_alerts()}</Text>
      </div>
      <Text size="small" className="text-muted-foreground">
        {m.lets_shoppers_leave_their_e_mail_on_an()}
      </Text>
      {canWrite ? (
        <div className="flex justify-end">
          <Button
            type="button"
            isLoading={save.isPending}
            disabled={enabled === saved}
            onClick={() => save.mutate()}
          >
            {m.save()}
          </Button>
        </div>
      ) : null}
    </div>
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
    <div className="flex flex-col gap-2">
      <Heading level="h3">{m.waiting_shoppers()}</Heading>
      {items.length === 0 ? (
        <Text size="small" className="text-muted-foreground">
          {m.no_one_is_waiting_for_a_restock()}
        </Text>
      ) : (
        <div className="overflow-x-auto">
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
        </div>
      )}
      {nextCursor ? (
        <Button type="button" size="small" variant="secondary" onClick={loadMore}>
          {m.load_more()}
        </Button>
      ) : null}
    </div>
  )
}
