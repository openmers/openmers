import {
  Alert,
  Badge,
  Button,
  Container,
  Heading,
  Hint,
  Input,
  Label,
  Skeleton,
  Text,
  toast,
} from "@openmers/ui"
import { Trash2 } from "@openmers/ui/icons"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { useMemo, useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { mainTranslation, useShopLanguages } from "../../lib/languages"
import { useDebouncedValue } from "../../lib/useDebouncedValue"
import { m } from "../../paraglide/messages.js"

export const RELATED_LIMIT = 12
const SEARCH_LIMIT = 10
const SEARCH_DEBOUNCE_MS = 300

function RelatedLabel({ publicId }: { publicId: string }) {
  const languages = useShopLanguages()
  const query = useQuery(rpc.admin.products.get.queryOptions({ input: { publicId } }))
  if (query.isPending) return <Skeleton className="h-5 w-32" />
  if (query.error) {
    return (
      <Text size="small" className="text-muted-foreground">
        {m.product_unavailable()}
      </Text>
    )
  }
  const name = mainTranslation(query.data?.translations ?? [], languages)?.name
  return (
    <Link
      to="/products/$productId"
      params={{ productId: publicId }}
      className="text-sm text-fg hover:underline"
    >
      {name || m.untitled_product()}
    </Link>
  )
}

/** Related (cross-sell) products card: search/pick products, remove, then save in order. */
export function ProductRelated({ productId, canWrite }: { productId: string; canWrite: boolean }) {
  const queryClient = useQueryClient()
  const input = { publicId: productId }
  const query = useQuery(rpc.admin.products.related.get.queryOptions({ input }))
  // Null until something is changed here: the list then follows the server, and a refetch keeps the changes.
  const [edited, setEdited] = useState<string[] | null>(null)
  const saved = query.data?.relatedProductIds ?? []
  const ids = edited ?? saved
  const [search, setSearch] = useState("")
  const q = useDebouncedValue(search.trim(), SEARCH_DEBOUNCE_MS)
  const list = useQuery(
    rpc.admin.products.list.queryOptions({ input: { limit: SEARCH_LIMIT, q: q || undefined } }),
  )
  const selected = new Set(ids)
  const results = useMemo(
    () => (list.data?.items ?? []).filter((item) => item.publicId !== productId),
    [list.data, productId],
  )
  const dirty = ids.length !== saved.length || ids.some((id, index) => id !== saved[index])
  const save = useMutation({
    mutationFn: (relatedProductIds: string[]) =>
      rpc.admin.products.related.set({ publicId: productId, relatedProductIds }),
    onSuccess: (result) => {
      queryClient.setQueryData(
        rpc.admin.products.related.get.queryOptions({ input }).queryKey,
        result,
      )
      setEdited(null)
      toast.success(m.related_products_saved())
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  return (
    <Container className="flex flex-col gap-3">
      <Heading level="h2">{m.related_products()}</Heading>
      <Text size="small" className="text-muted-foreground">
        {m.shown_as_you_may_also_like_on_this({ relatedlimit: RELATED_LIMIT })}
      </Text>
      {query.error ? <Alert variant="error">{toApiError(query.error).message}</Alert> : null}
      {!query.data && !query.error ? <Skeleton className="h-12 w-full" /> : null}
      {query.data ? (
        <>
          <div className="flex flex-col gap-2">
            {ids.length === 0 ? (
              <Text size="small" className="text-muted-foreground">
                {m.no_related_products_yet()}
              </Text>
            ) : (
              ids.map((id) => (
                <div
                  key={id}
                  className="flex items-center justify-between gap-2 rounded-md border border-border p-2"
                >
                  <RelatedLabel publicId={id} />
                  {canWrite ? (
                    <Button
                      type="button"
                      size="small"
                      variant="danger"
                      onClick={() => setEdited(ids.filter((entry) => entry !== id))}
                    >
                      <Trash2 aria-hidden />
                      {m.remove_2()}
                    </Button>
                  ) : null}
                </div>
              ))
            )}
          </div>
          {canWrite ? (
            <>
              <Label htmlFor="related-product-search">{m.search_products_to_relate()}</Label>
              <Input
                id="related-product-search"
                value={search}
                placeholder={m.name_or_sku()}
                onChange={(event) => setSearch(event.target.value)}
              />
              <Hint>{m.searches_every_product_most_recently_updated_first()}</Hint>
              {list.error ? <Alert variant="error">{toApiError(list.error).message}</Alert> : null}
              <div className="flex flex-col gap-2">
                {results.map((product) => {
                  const isSelected = selected.has(product.publicId)
                  return (
                    <div
                      key={product.publicId}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border p-2"
                    >
                      <div className="flex flex-col">
                        <Text size="small">{product.name || product.slug}</Text>
                        <Text size="small" className="text-muted-foreground">
                          {product.slug}
                        </Text>
                      </div>
                      <div className="flex items-center gap-2">
                        {isSelected ? <Badge>{m.related()}</Badge> : null}
                        <Button
                          type="button"
                          size="small"
                          variant="secondary"
                          disabled={isSelected || ids.length >= RELATED_LIMIT}
                          onClick={() => setEdited([...ids, product.publicId])}
                        >
                          {isSelected ? m.added_2() : m.add_2()}
                        </Button>
                      </div>
                    </div>
                  )
                })}
                {list.data && results.length === 0 ? (
                  <Text size="small" className="text-muted-foreground">
                    {m.no_products_match_the_search()}
                  </Text>
                ) : null}
              </div>
              <div>
                <Button
                  type="button"
                  variant="primary"
                  isLoading={save.isPending}
                  disabled={!dirty}
                  onClick={() => save.mutate(ids)}
                >
                  {m.save_related_products()}
                </Button>
              </div>
            </>
          ) : null}
        </>
      ) : null}
    </Container>
  )
}
