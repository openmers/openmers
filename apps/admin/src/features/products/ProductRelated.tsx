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
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { useEffect, useMemo, useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { mainTranslation, useShopLanguages } from "../../lib/languages"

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
        Product unavailable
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
      {name || "Untitled product"}
    </Link>
  )
}

/** Related (cross-sell) products card: search/pick products, remove, then save in order. */
export function ProductRelated({ productId, canWrite }: { productId: string; canWrite: boolean }) {
  const queryClient = useQueryClient()
  const input = { publicId: productId }
  const query = useQuery(rpc.admin.products.related.get.queryOptions({ input }))
  const [ids, setIds] = useState<string[]>([])
  const [search, setSearch] = useState("")
  const [q, setQ] = useState("")
  useEffect(() => {
    if (query.data) setIds(query.data.relatedProductIds)
  }, [query.data])
  useEffect(() => {
    const timer = setTimeout(() => setQ(search.trim()), SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [search])
  const list = useQuery(
    rpc.admin.products.list.queryOptions({ input: { limit: SEARCH_LIMIT, q: q || undefined } }),
  )
  const selected = useMemo(() => new Set(ids), [ids])
  const results = useMemo(
    () => (list.data?.items ?? []).filter((item) => item.publicId !== productId),
    [list.data, productId],
  )
  const saved = query.data?.relatedProductIds ?? []
  const dirty = ids.length !== saved.length || ids.some((id, index) => id !== saved[index])
  const save = useMutation({
    mutationFn: (relatedProductIds: string[]) =>
      rpc.admin.products.related.set({ publicId: productId, relatedProductIds }),
    onSuccess: (result) => {
      setIds(result.relatedProductIds)
      toast.success("Related products saved")
      void queryClient.invalidateQueries({
        queryKey: rpc.admin.products.related.get.key({ input }),
      })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  return (
    <Container className="flex flex-col gap-3">
      <Heading level="h2">Related products</Heading>
      <Text size="small" className="text-muted-foreground">
        Shown as &quot;You may also like&quot; on this product&apos;s storefront page. Up to{" "}
        {RELATED_LIMIT} products, in order.
      </Text>
      {query.error ? <Alert variant="error">{toApiError(query.error).message}</Alert> : null}
      {!query.data && !query.error ? <Skeleton className="h-12 w-full" /> : null}
      {query.data ? (
        <>
          <div className="flex flex-col gap-2">
            {ids.length === 0 ? (
              <Text size="small" className="text-muted-foreground">
                No related products yet.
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
                      onClick={() => setIds((current) => current.filter((entry) => entry !== id))}
                    >
                      Remove
                    </Button>
                  ) : null}
                </div>
              ))
            )}
          </div>
          {canWrite ? (
            <>
              <Label htmlFor="related-product-search">Search products to relate</Label>
              <Input
                id="related-product-search"
                value={search}
                placeholder="Name or SKU"
                onChange={(event) => setSearch(event.target.value)}
              />
              <Hint>Searches every product, most recently updated first.</Hint>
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
                        {isSelected ? <Badge size="2xsmall">Related</Badge> : null}
                        <Button
                          type="button"
                          size="small"
                          variant="secondary"
                          disabled={isSelected || ids.length >= RELATED_LIMIT}
                          onClick={() => setIds((current) => [...current, product.publicId])}
                        >
                          {isSelected ? "Added" : "Add"}
                        </Button>
                      </div>
                    </div>
                  )
                })}
                {list.data && results.length === 0 ? (
                  <Text size="small" className="text-muted-foreground">
                    No products match the search.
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
                  Save related products
                </Button>
              </div>
            </>
          ) : null}
        </>
      ) : null}
    </Container>
  )
}
