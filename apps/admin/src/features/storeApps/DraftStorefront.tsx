import type { AppPlace } from "@openmers/contract/appPlaces"
import { Alert, Container, Heading, Text } from "@openmers/ui"
import { m } from "../../paraglide/messages.js"
import { AppPageView } from "./AppPageView"
import type { DraftReview } from "./types"

const PLACE_NAMES: Record<AppPlace, () => string> = {
  home: m.on_the_home_page,
  collection: m.on_every_collection_page,
  product: m.on_every_product_page,
  cart: m.on_the_cart_page,
  checkout: m.on_the_checkout_page,
  checkoutSummary: m.below_the_totals_of_the_checkout,
  order: m.on_the_page_of_an_order,
  footer: m.at_the_bottom_of_every_page,
}

/** What visitors of the shop see of the app and may run, with a trial of every view. */
export function DraftStorefront({
  review,
  works,
  live,
}: {
  review: DraftReview
  works: boolean
  /** Shows the version visitors see now instead of the draft. */
  live?: boolean
}) {
  const { storefront } = review
  if (!storefront) return null
  const views = [
    ...storefront.pages.map(({ path, title }) => ({
      view: `page:${path}`,
      title: `${title} — /apps/${review.app.key}${path ? `/${path}` : ""}`,
    })),
    ...storefront.places.map((place) => ({ view: place, title: PLACE_NAMES[place]() })),
  ]
  const detail =
    storefront.functions.length > 0
      ? m.anyone_who_visits_the_shop_can_run_what({ functions: storefront.functions.join(", ") })
      : m.visitors_see_it_but_cannot_run_anything_of()
  return (
    <Container className="flex flex-col gap-3">
      <Heading level="h2">{m.in_the_shop()}</Heading>
      <Text size="small">
        {storefront.places.includes("cart")
          ? m.it_sees_the_items_in_the_cart({ detail })
          : m.it_never_sees_the_cart_the_checkout_or({ detail })}
      </Text>
      {works && !live ? (
        <Alert variant="info">{m.this_is_only_a_preview_visitors_see_it()}</Alert>
      ) : null}
      {views.map(({ view, title }) => (
        <div key={view} className={works ? "flex flex-col gap-2" : undefined}>
          <Text size="small" weight="plus">
            {title}
          </Text>
          {works ? (
            <AppPageView
              key={review.revision}
              {...(live ? { appKey: review.app.key } : { draft: review.id })}
              view={view}
            />
          ) : null}
        </div>
      ))}
    </Container>
  )
}
