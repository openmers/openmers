import {
  Container,
  Heading,
  Hint,
  PropertyRow,
  QuietSelectTrigger,
  Select,
  SelectContent,
  SelectItem,
  SelectValue,
} from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { MediaPicker } from "../../components/MediaPicker"
import { rpc } from "../../lib/api"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { coverMediaOptions } from "../blog/postsForm"
import type { CollectionFormValues } from "./collectionsForm"

const SORTS: [CollectionFormValues["defaultSort"], string][] = [
  ["default", m.by_hand()],
  ["sales", m.best_selling()],
  ["newest", m.newest()],
  ["price", m.price_low_to_high()],
  ["price_desc", m.price_high_to_low()],
  ["name", m.name()],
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
      <Heading level="h2">{m.storefront_page()}</Heading>
      <fieldset className="flex flex-col gap-3" disabled={!canSave}>
        {can("media:read") ? (
          <MediaPicker
            id="collectionImage"
            label={m.image()}
            value={values.imageMediaId}
            options={coverMediaOptions(
              media.data?.items ?? [],
              stored ? { publicId: values.imageMediaId, url: imageUrl } : null,
            )}
            noneLabel={m.no_image()}
            hint={m.shown_on_the_collection_page_and_when_its()}
            canUpload={can("media:write")}
            onChange={(imageMediaId) => onChange({ ...values, imageMediaId })}
          />
        ) : null}
        <PropertyRow label={m.product_order()} htmlFor="collectionSort">
          <Select
            value={values.defaultSort}
            onValueChange={(next) => {
              const sort = SORTS.find(([value]) => value === next)
              if (sort) onChange({ ...values, defaultSort: sort[0] })
            }}
          >
            <QuietSelectTrigger id="collectionSort">
              <SelectValue />
            </QuietSelectTrigger>
            <SelectContent align="end">
              {SORTS.map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </PropertyRow>
        <Hint>{m.visitors_can_still_choose_another_order()}</Hint>
      </fieldset>
    </Container>
  )
}
