import {
  Alert,
  Button,
  Container,
  Heading,
  Hint,
  IconButton,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Text,
  toast,
} from "@openmers/ui"
import { ArrowLeft } from "@openmers/ui/icons"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { MediaPicker } from "../../components/MediaPicker"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { IMAGE_ACCEPT, VIDEO_ACCEPT } from "../../lib/richTextImageUpload"
import { uploadMedia } from "../../lib/uploadMedia"
import type { ProductDetail } from "./productFormState"

const ALL = "all"

/** Images of the product, or of one option value, in display order: upload new ones or pick from the library. Saves at once. */
export function ProductImages({
  productId,
  options: productOptions = [],
}: {
  productId: string
  options?: ProductDetail["options"]
}) {
  const queryClient = useQueryClient()
  const { can } = usePermissions()
  const canWrite = can("products:write")
  const canUpload = canWrite && can("media:write")
  // An option value (a color) can have pictures of its own; "" is the product itself.
  const [level, setLevel] = useState("")
  const levels = productOptions.flatMap((option) =>
    option.values.map((value) => ({
      key: JSON.stringify([option.code, value.code]),
      label: `${option.name}: ${value.name}`,
      optionValue: { option: option.code, value: value.code },
    })),
  )
  const optionValue = levels.find((item) => item.key === level)?.optionValue
  const input = { publicId: productId, optionValue }
  const query = useQuery(rpc.admin.products.media.get.queryOptions({ input }))
  const library = useQuery({
    ...rpc.admin.media.list.queryOptions({ input: { limit: 100, mime: "image/" } }),
    enabled: canWrite && can("media:read"),
  })
  const [error, setError] = useState<string | null>(null)
  const images = query.data?.images ?? []
  const ids = images.map((item) => item.id)

  const save = useMutation({
    mutationFn: async (change: { mediaIds: string[]; files?: File[] }) => {
      const mediaIds = [...change.mediaIds]
      for (const file of change.files ?? []) mediaIds.push(await uploadMedia(file, "public"))
      return rpc.admin.products.media.set({ ...input, mediaIds })
    },
    onSuccess: async () => {
      setError(null)
      toast.success("Images saved")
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
  const set = (mediaIds: string[]) => save.mutate({ mediaIds })
  const moveUp = (index: number) => {
    const next = [...ids]
    next.splice(index - 1, 0, ...next.splice(index, 1))
    set(next)
  }

  const options = (library.data?.items ?? []).flatMap((item) =>
    item.image && !ids.includes(item.id)
      ? [{ publicId: item.id, url: item.image.url, fileName: item.fileName }]
      : [],
  )
  return (
    <Container className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Heading level="h3">Images</Heading>
        {levels.length > 0 ? (
          <Select
            size="small"
            value={level || ALL}
            disabled={save.isPending}
            onValueChange={(next) => {
              setError(null)
              setLevel(next === ALL ? "" : next)
            }}
          >
            <SelectTrigger aria-label="Images shown for" className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All variants</SelectItem>
              {levels.map((item) => (
                <SelectItem key={item.key} value={item.key}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
      </div>
      {query.error || error ? (
        <Alert variant="error">{error ?? toApiError(query.error).message}</Alert>
      ) : null}
      {query.data && images.length === 0 ? (
        <Text size="small" className="text-muted-foreground">
          {optionValue
            ? "No images of its own, so the images of all variants are shown."
            : "No images yet. The first image is shown in lists and search."}
        </Text>
      ) : null}
      <ul className="flex flex-wrap gap-3">
        {images.map((item, index) => {
          const name = item.fileName ?? `image ${index + 1}`
          return (
            <li key={item.id} className="flex w-32 flex-col gap-2">
              {item.video ? (
                <video
                  src={item.image.url}
                  aria-label={name}
                  controls
                  muted
                  preload="metadata"
                  className="h-32 w-32 rounded-md border border-border object-cover"
                />
              ) : (
                <img
                  src={item.image.url}
                  alt={name}
                  className="h-32 w-32 rounded-md border border-border object-cover"
                />
              )}
              {canWrite ? (
                <div className="flex gap-1">
                  <IconButton
                    type="button"
                    size="small"
                    aria-label={`Move ${name} forward`}
                    disabled={index === 0 || save.isPending}
                    onClick={() => moveUp(index)}
                  >
                    <ArrowLeft />
                  </IconButton>
                  <Button
                    type="button"
                    size="small"
                    variant="secondary"
                    aria-label={`Remove ${name}`}
                    disabled={save.isPending}
                    onClick={() => set(ids.filter((id) => id !== item.id))}
                  >
                    Remove
                  </Button>
                </div>
              ) : null}
            </li>
          )
        })}
      </ul>
      {canUpload && query.data ? (
        <div className="flex flex-col gap-1">
          <Label htmlFor="product-image-upload">Upload images or videos</Label>
          <Input
            id="product-image-upload"
            type="file"
            accept={`${IMAGE_ACCEPT},${VIDEO_ACCEPT}`}
            multiple
            disabled={save.isPending}
            onChange={(event) => {
              const files = [...(event.target.files ?? [])]
              event.target.value = ""
              if (files.length > 0) save.mutate({ mediaIds: ids, files })
            }}
          />
          <Hint>
            {save.isPending
              ? "Saving…"
              : "Pictures up to 20 MB, MP4 or WebM videos up to 100 MB. Videos are shown after the pictures."}
          </Hint>
        </div>
      ) : null}
      {canWrite && options.length > 0 ? (
        <MediaPicker
          id="product-image-library"
          label="Add from the media library"
          value=""
          options={options}
          noneLabel="Choose an image"
          onChange={(id) => {
            if (id && !save.isPending) set([...ids, id])
          }}
        />
      ) : null}
    </Container>
  )
}
