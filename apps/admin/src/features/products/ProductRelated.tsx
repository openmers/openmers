import { Alert, Container, Heading, Hint } from "@openmers/ui"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { RecordListField } from "../../components/RecordListField"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { useSaveWithPage } from "./pageSaves"

export const RELATED_LIMIT = 12

/** Products shown under this one in the shop, in order; the page's own button writes them. */
export function ProductRelated({ productId, canWrite }: { productId: string; canWrite: boolean }) {
  const queryClient = useQueryClient()
  const related = rpc.admin.products.related.get.queryOptions({ input: { publicId: productId } })
  const query = useQuery(related)
  // Null until something is changed here: the list then follows the server, and a refetch keeps the changes.
  const [edited, setEdited] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  useSaveWithPage("related", async () => {
    if (edited === null) return true
    try {
      const saved = await rpc.admin.products.related.set({
        publicId: productId,
        relatedProductIds: edited.split(",").flatMap((id) => id.trim() || []),
      })
      queryClient.setQueryData(related.queryKey, saved)
      setEdited(null)
      setProblem(null)
      return true
    } catch (error) {
      setProblem(toApiError(error).message)
      return false
    }
  })
  const failed = problem ?? (query.error ? toApiError(query.error).message : null)

  return (
    <Container className="flex flex-col gap-2">
      <Heading level="h3">{m.related_products()}</Heading>
      <Hint>{m.shown_as_you_may_also_like_on_this({ relatedlimit: RELATED_LIMIT })}</Hint>
      {failed ? (
        <Alert variant="error" data-error="">
          {failed}
        </Alert>
      ) : null}
      <RecordListField
        id="related-product-search"
        type="product"
        max={RELATED_LIMIT}
        exclude={[productId]}
        value={edited ?? query.data?.relatedProductIds.join(", ") ?? ""}
        disabled={!canWrite || !query.data}
        onChange={setEdited}
      />
    </Container>
  )
}
