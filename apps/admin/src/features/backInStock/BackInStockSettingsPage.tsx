import {
  Alert,
  Button,
  Container,
  SkeletonCard,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  toast,
} from "@openmers/ui"
import { Bell } from "@openmers/ui/icons"
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { EmptyCard, SettingsPage, SettingsSection, SwitchRow } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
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
  if (!query.data) return <SkeletonCard className="h-32" />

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
          {query.data.enabled ? (
            <BackInStockDemand />
          ) : (
            <EmptyCard icon={Bell} title={m.back_in_stock_off_hint()} />
          )}
        </SettingsSection>
      ) : null}
    </SettingsPage>
  )
}

/** Variants with the most pending sign-ups in the current channel; addresses never reach the admin. */
function BackInStockDemand() {
  const query = useInfiniteQuery(
    rpc.admin.backInStock.subscriptions.demand.infiniteOptions<string | undefined>({
      input: (cursor) => ({ cursor, limit: DEMAND_PAGE_SIZE }),
      initialPageParam: undefined,
      getNextPageParam: (last) => last.nextCursor ?? undefined,
    }),
  )
  const items = query.data?.pages.flatMap((page) => page.items) ?? []

  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <SkeletonCard className="h-24" />

  return (
    <>
      {items.length === 0 ? (
        <EmptyCard icon={Bell} title={m.no_one_is_waiting_for_a_restock()} />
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
      {query.hasNextPage ? (
        <Button
          type="button"
          size="small"
          variant="secondary"
          className="self-start"
          isLoading={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          {m.load_more()}
        </Button>
      ) : null}
    </>
  )
}
