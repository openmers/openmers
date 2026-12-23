import { Container, Heading, Text } from "@openmers/ui"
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
    ...(storefront.product ? [{ view: "product", title: "On every product page" }] : []),
  ]
  return (
    <Container className="flex flex-col gap-3">
      <Heading level="h2">In the shop</Heading>
      <Text size="small">
        {storefront.functions.length > 0
          ? `Anyone who visits the shop can run: ${storefront.functions.join(", ")}. What these answer is public. They learn which signed-in customer asks.`
          : "Visitors see it but cannot run anything of it."}{" "}
        It never sees the cart, the checkout or a visitor's cookies.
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
