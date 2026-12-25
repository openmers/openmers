import { Container, Heading, Text } from "@openmers/ui"
import { m } from "../../paraglide/messages.js"
import { AppPageView } from "./AppPageView"
import type { DraftReview } from "./types"

/** What visitors of the shop see of the app and may run, with a trial of every view. */
export function DraftStorefront({ review, works }: { review: DraftReview; works: boolean }) {
  const { storefront } = review
  if (!storefront) return null
  const views = [
    ...storefront.pages.map(({ path, title }) => ({
      view: `page:${path}`,
      title: `${title} — /apps/${review.app.key}${path ? `/${path}` : ""}`,
    })),
    ...(storefront.product ? [{ view: "product", title: m.on_every_product_page() }] : []),
    ...(storefront.cart ? [{ view: "cart", title: m.on_the_cart_page() }] : []),
  ]
  const detail =
    storefront.functions.length > 0
      ? m.anyone_who_visits_the_shop_can_run_what({ functions: storefront.functions.join(", ") })
      : m.visitors_see_it_but_cannot_run_anything_of()
  return (
    <Container className="flex flex-col gap-3">
      <Heading level="h2">{m.in_the_shop()}</Heading>
      <Text size="small">
        {storefront.cart
          ? m.it_sees_the_items_in_the_cart({ detail })
          : m.it_never_sees_the_cart_the_checkout_or({ detail })}
      </Text>
      {views.map(({ view, title }) => (
        <div key={view} className={works ? "flex h-96 flex-col gap-2" : undefined}>
          <Text size="small" weight="plus">
            {title}
          </Text>
          {works ? <AppPageView key={review.revision} draft={review.id} view={view} /> : null}
        </div>
      ))}
    </Container>
  )
}
