import { sectionName } from "@openmers/contract/shortAddress"
import { Hint, IconButton, Input, Label, SearchPreview, Textarea } from "@openmers/ui"
import { Pencil } from "@openmers/ui/icons"
import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { SlugInput, shownSlug, type useSlugs } from "../../components/SlugField"
import { rpc } from "../../lib/api"
import { usePermissions } from "../../lib/permissions"
import { useActiveChannel } from "../../lib/useChannelCurrency"
import { useShopUrl } from "../../lib/useShopUrl"
import { m } from "../../paraglide/messages.js"
import type { ProductTranslationValues } from "./productFormState"

/** What search engines show of a title and of a text. */
const TITLE = 70
const DESCRIPTION = 160

const plain = (html: string) =>
  (new DOMParser().parseFromString(html, "text/html").body.textContent ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, DESCRIPTION)

/** How the product may look in search results; the pencil opens its texts and its address. */
export function SearchListing({
  item,
  slugs,
  robots,
  robotsError,
  disabled,
  onChange,
  onRobotsChange,
}: {
  item: ProductTranslationValues
  slugs: ReturnType<typeof useSlugs>
  robots: string
  robotsError?: string
  disabled: boolean
  onChange: (patch: Partial<ProductTranslationValues>) => void
  onRobotsChange: (robots: string) => void
}) {
  const [opened, setOpened] = useState(false)
  const open = opened || Boolean(robotsError)
  const { lang } = item
  const shop = useShopUrl()
  const channel = useActiveChannel()
  const { can } = usePermissions()
  const addresses = useQuery({
    ...rpc.admin.store.addresses.get.queryOptions(),
    enabled: can("settings:read"),
  })
  const before = addresses.data?.short ? "" : `${sectionName(lang, "products")}/`
  const address = `${shop.replace(/\/$/, "")}/${before}${shownSlug(slugs, item)}`
  const description = plain(item.description)

  return (
    <section aria-label={m.search_listing()} className="flex flex-col gap-2">
      <div className="flex min-h-7 items-center justify-between gap-3">
        <h2 className="font-medium text-base">{m.search_listing()}</h2>
        <IconButton
          type="button"
          size="small"
          variant="transparent"
          aria-label={m.edit_search_listing()}
          title={m.edit_search_listing()}
          aria-expanded={open}
          onClick={() => setOpened(!open)}
        >
          <Pencil aria-hidden />
        </IconButton>
      </div>
      {open ? (
        <fieldset
          disabled={disabled}
          className="squircle flex flex-col gap-4 rounded-(--radius-popover) bg-muted p-4"
        >
          <div className="flex flex-col gap-1">
            <Label htmlFor={`seoTitle-${lang}`}>{m.page_title()}</Label>
            <Input
              id={`seoTitle-${lang}`}
              value={item.seoTitle}
              placeholder={item.name}
              maxLength={200}
              aria-describedby={`seoTitle-${lang}-count`}
              onChange={(event) => onChange({ seoTitle: event.target.value })}
            />
            <Hint id={`seoTitle-${lang}-count`}>
              {m.characters({ count: item.seoTitle.length, max: TITLE })}
            </Hint>
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor={`seoDescription-${lang}`}>{m.meta_description()}</Label>
            <Textarea
              id={`seoDescription-${lang}`}
              rows={3}
              value={item.seoDescription}
              placeholder={description}
              maxLength={500}
              aria-describedby={`seoDescription-${lang}-count`}
              onChange={(event) => onChange({ seoDescription: event.target.value })}
            />
            <Hint id={`seoDescription-${lang}-count`}>
              {m.characters({ count: item.seoDescription.length, max: DESCRIPTION })}
            </Hint>
          </div>
          <SlugInput
            item={item}
            slugs={slugs}
            before={before}
            address={address}
            onChange={(slug) => onChange({ slug })}
          />
          <div className="flex flex-col gap-1">
            <Label htmlFor="robots">{m.robots()}</Label>
            <Input
              id="robots"
              value={robots}
              placeholder="noindex"
              aria-invalid={robotsError ? true : undefined}
              aria-describedby="robots-hint"
              onChange={(event) => onRobotsChange(event.target.value)}
            />
            <Hint id="robots-hint" variant={robotsError ? "error" : "info"}>
              {robotsError ?? m.robots_hint()}
            </Hint>
          </div>
        </fieldset>
      ) : (
        <SearchPreview
          siteName={channel?.statementName ?? new URL(shop).host}
          url={address}
          title={item.seoTitle.trim() || item.name.trim()}
          description={item.seoDescription.trim() || description}
          emptyText={m.search_listing_empty()}
        />
      )}
    </section>
  )
}
