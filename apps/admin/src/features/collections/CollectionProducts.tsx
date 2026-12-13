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
      toast.success(action === "add" ? "Product added" : "Product removed")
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
      <Heading level="h2">Products</Heading>
      <Text size="small" className="text-muted-foreground">
        Membership applies to every variant of a product. Products must be visible on this channel.
      </Text>
      {products.error ? <Alert variant="error">{toApiError(products.error).message}</Alert> : null}

      <div className="flex flex-col gap-2">
        <Label htmlFor="collection-product-search">Search products</Label>
        <Input
          id="collection-product-search"
          value={search}
          placeholder="Name or SKU"
          onChange={(event) => setSearch(event.target.value)}
        />
        <Hint>Searches every product, most recently updated first.</Hint>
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
                  {isMember ? <Badge size="2xsmall">Member</Badge> : null}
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
                      {isMember ? "Remove" : "Add"}
                    </Button>
                  ) : null}
                </div>
              </div>
            )
          })}
          {results.length === 0 && !products.isPending ? (
            <Text size="small" className="text-muted-foreground">
              No products match the search.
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
              Load more
            </Button>
          ) : null}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <Label>Current members</Label>
        {collection.productPublicIds.length === 0 ? (
          <Text size="small" className="text-muted-foreground">
            No products in this collection.
          </Text>
        ) : (
          <div className="flex flex-wrap gap-2">
            {collection.productPublicIds.map((publicId) => (
              <Badge key={publicId} size="2xsmall">
                {names.current.get(publicId) || publicId}
              </Badge>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
