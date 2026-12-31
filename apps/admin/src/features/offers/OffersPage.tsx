import type { OfferKind } from "@openmers/contract/offers"
import { Alert, Badge, buttonVariants, StatusBadge, Text } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { useState } from "react"
import { SettingsPage } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { OFFER_LOOKS, OFFER_ORDER } from "./kinds"
import { TemplatePicture } from "./TemplatePicture"

const PLACES = {
  product: m.offers_at_product(),
  cart: m.offers_at_cart(),
  after: m.offers_at_after(),
  store: m.offers_at_store(),
}
/** The ready one whose picture stands for its kind. */
const COVERS: Record<OfferKind, string> = {
  bundle: "quantity",
  upsell: "together",
  after: "one",
  cart: "minimal",
  gift: "withProduct",
  banner: "countdown",
  popup: "wheel",
}
const FILTERS = [
  { id: "all", label: m.all() },
  { id: "live", label: m.offers_live() },
  ...Object.entries(PLACES).map(([id, label]) => ({ id, label })),
]

/** Every kind of sales tool as a card with a picture of it, and whether it is live. */
export function OffersPage() {
  const query = useQuery(rpc.admin.offers.list.queryOptions({ input: {} }))
  const [filter, setFilter] = useState("all")
  const of = (kind: OfferKind) => query.data?.items.filter((offer) => offer.kind === kind) ?? []
  const live = (kind: OfferKind) => of(kind).filter(({ status }) => status === "live").length
  const passes = (kind: OfferKind, by: string) =>
    by === "all" || (by === "live" ? live(kind) > 0 : OFFER_LOOKS[kind].at === by)
  return (
    <SettingsPage wide title={m.offers_modules()} hint={m.offers_modules_hint()}>
      {query.error ? <Alert variant="error">{toApiError(query.error).message}</Alert> : null}
      <div className="flex flex-wrap gap-1">
        {FILTERS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={filter === id}
            onClick={() => setFilter(id)}
            className="flex h-8 cursor-pointer items-center gap-2 rounded-(--radius-item) px-3 text-muted-foreground text-sm outline-ring hover:text-foreground focus-visible:outline-2 aria-pressed:bg-muted aria-pressed:font-medium aria-pressed:text-foreground"
          >
            {label}
            {id === "all" || id === "live" ? (
              <Badge>{OFFER_ORDER.filter((kind) => passes(kind, id)).length}</Badge>
            ) : null}
          </button>
        ))}
      </div>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {OFFER_ORDER.filter((kind) => passes(kind, filter)).map((kind) => {
          const { many, hint, icon: Icon, at } = OFFER_LOOKS[kind]
          const count = live(kind)
          const started = of(kind).length > 0
          return (
            <li
              key={kind}
              className="squircle flex flex-col gap-3 rounded-(--radius-card) bg-card p-3 shadow-(--elevation-card)"
            >
              <TemplatePicture kind={kind} id={COVERS[kind]} />
              <div className="flex items-center gap-3 px-1">
                <span className="squircle grid size-9 shrink-0 place-items-center rounded-(--radius-item) bg-muted text-muted-foreground">
                  <Icon aria-hidden className="size-4" />
                </span>
                <div className="flex min-w-0 flex-col">
                  <h2 className="truncate font-medium text-sm">{many}</h2>
                  <Text size="small" className="text-muted-foreground">
                    {PLACES[at]}
                  </Text>
                </div>
                {query.data ? (
                  <StatusBadge color={count > 0 ? "green" : "grey"} className="ms-auto shrink-0">
                    {count > 0 ? m.offers_count({ count }) : started ? m.draft() : m.offers_off()}
                  </StatusBadge>
                ) : null}
              </div>
              <Text size="small" className="flex-1 px-1 text-muted-foreground">
                {hint}
              </Text>
              <Link
                to={started ? "/offers/$kind" : "/offers/$kind/new"}
                params={{ kind }}
                aria-label={`${started ? m.offers_continue() : m.offers_set_up()}: ${many}`}
                className={buttonVariants({ size: "small", variant: "secondary" })}
              >
                {started ? m.offers_continue() : m.offers_set_up()}
              </Link>
            </li>
          )
        })}
      </ul>
    </SettingsPage>
  )
}
