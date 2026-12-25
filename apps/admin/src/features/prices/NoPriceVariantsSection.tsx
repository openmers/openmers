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
} from "@openmers/ui"
import { CircleCheck } from "@openmers/ui/icons"
import { useInfiniteQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { EmptyCard, SettingsSection } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"

const PAGE_SIZE = 25

/**
 * Active variants without a row in the channel's default price list; "Load more" adds the next page.
 */
export function NoPriceVariantsSection({ priceListId }: { priceListId?: string }) {
  const query = useInfiniteQuery(
    rpc.admin.prices.noPrice.infiniteOptions<string | undefined>({
      input: (cursor) => ({ cursor, limit: PAGE_SIZE }),
      initialPageParam: undefined,
      getNextPageParam: (last) => last.nextCursor ?? undefined,
    }),
  )
  const items = query.data?.pages.flatMap((page) => page.items) ?? []

  return (
    <SettingsSection
      title={m.variants_without_a_price()}
      hint={m.in_the_default_price_list({
        count: items.length,
        detail: query.hasNextPage ? "+" : "",
      })}
    >
      {query.error ? (
        <Alert variant="error">{toApiError(query.error).message}</Alert>
      ) : !query.data && items.length === 0 ? (
        <Skeleton className="h-16" />
      ) : items.length === 0 ? (
        <EmptyCard icon={CircleCheck} title={m.every_active_variant_has_a_price()} />
      ) : (
        <Container>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHeaderCell>{m.sku()}</TableHeaderCell>
                <TableHeaderCell>{m.product()}</TableHeaderCell>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((item) => (
                <TableRow key={item.variantPublicId}>
                  <TableCell>
                    {priceListId ? (
                      <Link
                        to="/settings/prices/$priceListId"
                        params={{ priceListId }}
                        className="hover:underline"
                      >
                        {item.sku}
                      </Link>
                    ) : (
                      item.sku
                    )}
                  </TableCell>
                  <TableCell className="tabular-nums text-muted-foreground">
                    {item.productPublicId}
                  </TableCell>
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
    </SettingsSection>
  )
}
