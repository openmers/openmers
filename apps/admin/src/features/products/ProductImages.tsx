import {
  Alert,
  type MediaItem,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  toast,
} from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { uploadMedia } from "../../lib/uploadMedia"
import { m } from "../../paraglide/messages.js"
import { ProductMedia } from "./media/ProductMedia"
import type { ProductDetail } from "./productFormState"

const ALL = "all"

/** Images of a stored product, or of one of its option values, in display order. Saves at once. */
export function ProductImages({
  productId,
  options = [],
}: {
  productId: string
  options?: ProductDetail["options"]
}) {
  const queryClient = useQueryClient()
  const { can } = usePermissions()
  const canWrite = can("products:write")
  // An option value (a color) can have pictures of its own; "" is the product itself.
  const [level, setLevel] = useState("")
  const levels = options.flatMap((option) =>
    option.values.map((value) => ({
      key: JSON.stringify([option.code, value.code]),
      label: `${option.name}: ${value.name}`,
      optionValue: { option: option.code, value: value.code },
    })),
  )
  const optionValue = levels.find((item) => item.key === level)?.optionValue
  const input = { publicId: productId, optionValue }
  const query = useQuery(rpc.admin.products.media.get.queryOptions({ input }))
  const [error, setError] = useState<string | null>(null)
  const items = (query.data?.images ?? []).map(
    ({ id, fileName, image, video }, index): MediaItem => ({
      id,
      src: image.url,
      alt: fileName ?? m.image_2({ index: index + 1 }),
      video,
    }),
  )
  const ids = items.map((item) => item.id)

  const save = useMutation({
    mutationFn: async (change: { mediaIds: string[]; files?: File[] }) => {
      const mediaIds = [...change.mediaIds]
      for (const file of change.files ?? []) mediaIds.push(await uploadMedia(file, "public"))
      return rpc.admin.products.media.set({ ...input, mediaIds })
    },
    onSuccess: async () => {
      setError(null)
      toast.success(m.images_saved())
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: rpc.admin.products.media.get.key({ input }) }),
        queryClient.invalidateQueries({ queryKey: rpc.admin.media.key() }),
      ])
    },
    // Upload errors explain themselves ("File rejected"); API errors are mapped to plain words.
    onError: (failure) =>
      setError(
        failure instanceof Error && failure.constructor === Error
          ? failure.message
          : toApiError(failure).message,
      ),
  })

  if (query.isPending) return <Skeleton className="h-36 rounded-(--radius-card)" />
  return (
    <div className="flex flex-col gap-3">
      {query.error || error ? (
        <Alert variant="error">{error ?? toApiError(query.error).message}</Alert>
      ) : null}
      <ProductMedia
        items={items}
        busy={save.isPending}
        hint={optionValue ? m.no_images_of_its_own_so_the_images() : undefined}
        onItemsChange={
          canWrite ? (next) => save.mutate({ mediaIds: next.map((item) => item.id) }) : undefined
        }
        onFiles={
          canWrite && can("media:write") && query.data
            ? (files) => save.mutate({ mediaIds: ids, files })
            : undefined
        }
        onPick={
          canWrite && query.data
            ? (item) => save.mutate({ mediaIds: [...ids, item.id] })
            : undefined
        }
        actions={
          levels.length > 0 ? (
            <Select
              size="small"
              value={level || ALL}
              disabled={save.isPending}
              onValueChange={(next) => {
                setError(null)
                setLevel(next === ALL ? "" : next)
              }}
            >
              <SelectTrigger aria-label={m.images_shown_for()} className="w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>{m.all_variants()}</SelectItem>
                {levels.map((item) => (
                  <SelectItem key={item.key} value={item.key}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null
        }
      />
    </div>
  )
}
