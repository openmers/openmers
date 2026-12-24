import {
  Container,
  Heading,
  Hint,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { MediaPicker } from "../../components/MediaPicker"
import { rpc } from "../../lib/api"
import { usePermissions } from "../../lib/permissions"
import { coverMediaOptions } from "../blog/postsForm"
import type { CollectionFormValues } from "./collectionsForm"

const SORTS: [CollectionFormValues["defaultSort"], string][] = [
  ["default", "By hand"],
  ["sales", "Best selling"],
  ["newest", "Newest"],
  ["price", "Price, low to high"],
  ["price_desc", "Price, high to low"],
  ["name", "Name"],
]

/** Image and product order of the collection's storefront page. */
export function CollectionLook({
  values,
  imageUrl,
  canSave,
  onChange,
}: {
  values: CollectionFormValues
  /** Address of the stored image, which may be older than the picker's page. */
  imageUrl?: string | null
  canSave: boolean
  onChange: (values: CollectionFormValues) => void
}) {
  const { can } = usePermissions()
  const media = useQuery({
    ...rpc.admin.media.list.queryOptions({ input: { limit: 50 } }),
    enabled: can("media:read"),
  })
  const stored = values.imageMediaId && imageUrl
  return (
    <Container className="flex flex-col gap-3">
      <Heading level="h2">Storefront page</Heading>
      <fieldset className="flex flex-col gap-3" disabled={!canSave}>
        {can("media:read") ? (
          <MediaPicker
            id="collectionImage"
            label="Image"
            value={values.imageMediaId}
            options={coverMediaOptions(
              media.data?.items ?? [],
              stored ? { publicId: values.imageMediaId, url: imageUrl } : null,
            )}
            noneLabel="No image"
            hint="Shown on the collection page and when its link is shared."
            canUpload={can("media:write")}
            onChange={(imageMediaId) => onChange({ ...values, imageMediaId })}
          />
        ) : null}
        <div className="flex flex-col gap-1">
          <Label htmlFor="collectionSort">Product order</Label>
          <Select
            value={values.defaultSort}
            onValueChange={(next) => {
              const sort = SORTS.find(([value]) => value === next)
              if (sort) onChange({ ...values, defaultSort: sort[0] })
            }}
          >
            <SelectTrigger id="collectionSort">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SORTS.map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Hint>Visitors can still choose another order.</Hint>
        </div>
      </fieldset>
    </Container>
  )
}
