import {
  type AddressSection,
  isShortAddress,
  sectionName,
  tagSectionName,
} from "@openmers/contract/shortAddress"
import { Hint, IconButton, Input, Label, SearchPreview, Textarea } from "@openmers/ui"
import { Pencil } from "@openmers/ui/icons"
import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../lib/api"
import { usePermissions } from "../lib/permissions"
import { useActiveChannel } from "../lib/useChannelCurrency"
import { useShopUrl } from "../lib/useShopUrl"
import { m } from "../paraglide/messages.js"
import { SlugInput, shownSlug, type useSlugs } from "./SlugInput"

/** What search engines show of a title and of a text. */
const TITLE = 70
const DESCRIPTION = 160

const plain = (html: string) =>
  (new DOMParser().parseFromString(html, "text/html").body.textContent ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, DESCRIPTION)

export type ListingItem = {
  lang: string
  /** Title or name the address and the page title follow. */
  name: string
  slug: string
  /** Missing for a record that has no texts of its own for search engines. */
  seoTitle?: string
  seoDescription?: string
}
type Patch = { slug?: string; seoTitle?: string; seoDescription?: string }

/** How a record may look in search results; the pencil opens its texts and its address. */
export function SearchListing({
  section,
  item,
  text = "",
  slugs,
  robots,
  disabled,
  onChange,
}: {
  /** Where the record stands in the shop. */
  section: AddressSection | "tag"
  item: ListingItem
  /** HTML the description follows while it is empty. */
  text?: string
  slugs: ReturnType<typeof useSlugs>
  robots?: { value: string; error?: string; onChange: (robots: string) => void }
  disabled: boolean
  onChange: (patch: Patch) => void
}) {
  const [opened, setOpened] = useState(false)
  const open = opened || Boolean(robots?.error)
  const { lang, seoTitle, seoDescription } = item
  const shop = useShopUrl()
  const channel = useActiveChannel()
  const { can } = usePermissions()
  const addresses = useQuery({
    ...rpc.admin.store.addresses.get.queryOptions(),
    enabled: can("settings:read") && (section === "products" || section === "collections"),
  })
  const slug = shownSlug(slugs, item)
  const words = section === "tag" ? tagSectionName(lang) : sectionName(lang, section)
  const shape = addresses.data && { ...addresses.data, clashes: {} }
  const before = isShortAddress(shape, section, lang, slug) ? "" : `${words}/`
  const address = `${shop.replace(/\/$/, "")}/${before}${slug}`
  const description = plain(text)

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
          {seoTitle === undefined ? null : (
            <div className="flex flex-col gap-1">
              <Label htmlFor={`seoTitle-${lang}`}>{m.page_title()}</Label>
              <Input
                id={`seoTitle-${lang}`}
                value={seoTitle}
                placeholder={item.name}
                maxLength={200}
                aria-describedby={`seoTitle-${lang}-count`}
                onChange={(event) => onChange({ seoTitle: event.target.value })}
              />
              <Hint id={`seoTitle-${lang}-count`}>
                {m.characters({ count: seoTitle.length, max: TITLE })}
              </Hint>
            </div>
          )}
          {seoDescription === undefined ? null : (
            <div className="flex flex-col gap-1">
              <Label htmlFor={`seoDescription-${lang}`}>{m.meta_description()}</Label>
              <Textarea
                id={`seoDescription-${lang}`}
                rows={3}
                value={seoDescription}
                placeholder={description}
                maxLength={500}
                aria-describedby={`seoDescription-${lang}-count`}
                onChange={(event) => onChange({ seoDescription: event.target.value })}
              />
              <Hint id={`seoDescription-${lang}-count`}>
                {m.characters({ count: seoDescription.length, max: DESCRIPTION })}
              </Hint>
            </div>
          )}
          <SlugInput
            item={item}
            slugs={slugs}
            before={before}
            address={address}
            onChange={(slug) => onChange({ slug })}
          />
          {robots ? (
            <div className="flex flex-col gap-1">
              <Label htmlFor="robots">{m.robots()}</Label>
              <Input
                id="robots"
                value={robots.value}
                placeholder="noindex"
                aria-invalid={robots.error ? true : undefined}
                aria-describedby="robots-hint"
                onChange={(event) => robots.onChange(event.target.value)}
              />
              <Hint id="robots-hint" variant={robots.error ? "error" : "info"}>
                {robots.error ?? m.robots_hint()}
              </Hint>
            </div>
          ) : null}
        </fieldset>
      ) : (
        <SearchPreview
          siteName={channel?.statementName ?? new URL(shop).host}
          url={address}
          title={seoTitle?.trim() || item.name.trim()}
          description={seoDescription?.trim() || description}
          emptyText={m.search_listing_empty()}
        />
      )}
    </section>
  )
}
