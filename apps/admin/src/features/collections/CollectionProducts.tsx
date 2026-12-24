import { Alert, Badge, Button, Heading, Hint, Input, Label, Text, toast } from "@openmers/ui"
import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query"
import { useEffect, useMemo, useRef, useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { CollectionMemberOrder } from "./CollectionMemberOrder"
import type { CollectionDetail } from "./collectionsForm"

export const PRODUCT_PAGE_SIZE = 50
const SEARCH_DEBOUNCE_MS = 300

/** Manual membership: server search over every product, then add or remove one at a time. */
export function CollectionProducts({
  collection,
  canWrite,
  onSaved,
}: {
  collection: CollectionDetail
  canWrite: boolean
  onSaved: (productPublicIds: string[]) => void
}) {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState("")
  const [q, setQ] = useState("")
  useEffect(() => {
    // One request per pause in typing, not per keystroke.
    const timer = setTimeout(() => setQ(search.trim()), SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [search])
  const products = useInfiniteQuery({
    ...rpc.admin.products.list.infiniteOptions<string | undefined>({
      input: (cursor) => ({ cursor, limit: PRODUCT_PAGE_SIZE, q: q || undefined }),
      initialPageParam: undefined,
      getNextPageParam: (last) => last.nextCursor ?? undefined,
    }),
    placeholderData: keepPreviousData,
  })
  const results = useMemo(
    () => products.data?.pages.flatMap((page) => page.items) ?? [],
    [products.data],
  )
  const members = useMemo(() => new Set(collection.productPublicIds), [collection.productPublicIds])
  // Remembers names seen in any search so members outside the current results keep a label.
  const names = useRef(new Map<string, string>())
  for (const item of results) names.current.set(item.publicId, item.name || item.slug)

  const mutation = useMutation({
    mutationFn: async (input: { action: "add" | "remove"; productPublicId: string }) => {
      const payload = { publicId: collection.publicId, productPublicIds: [input.productPublicId] }
      const result =
        input.action === "add"
          ? await rpc.admin.collections.addProducts(payload)
          : await rpc.admin.collections.removeProducts(payload)
      return { result, action: input.action }
    },
    onSuccess: ({ result, action }) => {
      toast.success(action === "add" ? m.product_added() : m.product_removed())
      const added = new Set([...members, ...result.productPublicIds])
      if (action === "remove") {
        for (const id of result.productPublicIds) added.delete(id)
      }
      onSaved([...added])
      void queryClient.invalidateQueries({
        queryKey: rpc.admin.collections.get.key({ input: { publicId: collection.publicId } }),
      })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  return (
    <div className="flex flex-col gap-3">
      <Heading level="h2">{m.products()}</Heading>
      <Text size="small" className="text-muted-foreground">
        {collection.rule
          ? m.members_follow_the_membership_rule_and_cannot_be()
          : m.membership_applies_to_every_variant_of_a_product()}
      </Text>
      {products.error ? <Alert variant="error">{toApiError(products.error).message}</Alert> : null}

      <div className="flex flex-col gap-2">
        <Label htmlFor="collection-product-search">{m.search_products()}</Label>
        <Input
          id="collection-product-search"
          maxLength={100}
          value={search}
          placeholder={m.name_or_sku()}
          onChange={(event) => setSearch(event.target.value)}
        />
        <Hint>{m.searches_every_product_most_recently_updated_first()}</Hint>
        <div className="flex flex-col gap-2">
          {results.map((product) => {
            const isMember = members.has(product.publicId)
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
                  {isMember ? <Badge>{m.member()}</Badge> : null}
                  {canWrite ? (
                    <Button
                      type="button"
                      size="small"
                      variant={isMember ? "danger" : "secondary"}
                      isLoading={mutation.isPending}
                      onClick={() =>
                        mutation.mutate({
                          action: isMember ? "remove" : "add",
                          productPublicId: product.publicId,
                        })
                      }
                    >
                      {isMember ? m.remove_2() : m.add_2()}
                    </Button>
                  ) : null}
                </div>
              </div>
            )
          })}
          {results.length === 0 && !products.isPending ? (
            <Text size="small" className="text-muted-foreground">
              {m.no_products_match_the_search()}
            </Text>
          ) : null}
          {products.hasNextPage ? (
            <Button
              type="button"
              size="small"
              variant="secondary"
              isLoading={products.isFetchingNextPage}
              onClick={() => void products.fetchNextPage()}
            >
              {m.load_more()}
            </Button>
          ) : null}
        </div>
      </div>

      <CollectionMemberOrder
        collectionPublicId={collection.publicId}
        productPublicIds={collection.productPublicIds}
        label={(publicId) => names.current.get(publicId) || publicId}
        canWrite={canWrite}
        onSaved={onSaved}
      />
    </div>
  )
}
