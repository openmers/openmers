import { Alert, Button, Container, Heading, SkeletonCard, Text } from "@openmers/ui"
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query"
import { useMemo, useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { ReturnItem } from "./ReturnItem"
import { StartReturnDialog } from "./StartReturnDialog"

type Line = { id: string; name: string; quantity: number; returnableQuantity: number }

/** Returns of one order: list plus the state actions; writes need `orders:write`. */
export function ReturnsPanel({
  orderId,
  lines,
  currency,
}: {
  orderId: string
  lines: Line[]
  currency: string
}) {
  const { can } = usePermissions()
  const canWrite = can("orders:write")
  const returnable = useMemo(
    () =>
      lines
        .filter((line) => line.returnableQuantity > 0)
        .map((line) => ({ id: line.id, name: line.name, quantity: line.returnableQuantity })),
    [lines],
  )
  const [startOpen, setStartOpen] = useState(false)
  const queryClient = useQueryClient()
  const query = useInfiniteQuery(
    rpc.admin.returns.list.infiniteOptions<string | undefined>({
      input: (cursor) => ({ orderId, cursor }),
      initialPageParam: undefined,
      getNextPageParam: (last) => last.nextCursor ?? undefined,
    }),
  )

  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <SkeletonCard className="h-24" />

  const returns = query.data.pages.flatMap((page) => page.items)
  if (returns.length === 0 && !canWrite) return null

  const invalidate = () => {
    void queryClient.invalidateQueries({
      queryKey: rpc.admin.returns.list.key({ input: { orderId } }),
    })
    void queryClient.invalidateQueries({
      queryKey: rpc.admin.orders.get.key({ input: { id: orderId } }),
    })
  }

  return (
    <Container className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <Heading level="h3">{m.returns()}</Heading>
        {canWrite && returnable.length > 0 ? (
          <Button type="button" size="small" onClick={() => setStartOpen(true)}>
            {m.start_return()}
          </Button>
        ) : null}
      </div>
      {returns.length === 0 ? (
        <Text size="small" className="text-muted-foreground">
          {canWrite && returnable.length === 0
            ? m.no_returns_yet_delivered_items_can_be_returned()
            : m.no_returns_yet()}
        </Text>
      ) : null}
      {returns.map((item) => (
        <ReturnItem
          key={item.id}
          orderId={orderId}
          item={item}
          lines={lines}
          currency={currency}
          canWrite={canWrite}
        />
      ))}
      {query.hasNextPage ? (
        <Button
          type="button"
          size="small"
          variant="secondary"
          isLoading={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          {m.load_more()}
        </Button>
      ) : null}

      <StartReturnDialog
        open={startOpen}
        onOpenChange={setStartOpen}
        orderId={orderId}
        lines={returnable}
        onCreated={invalidate}
      />
    </Container>
  )
}
