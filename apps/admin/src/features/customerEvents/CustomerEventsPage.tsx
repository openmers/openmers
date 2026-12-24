import type { CustomerEvents, Pixel } from "@openmers/contract"
import { Alert, buttonVariants, Container, Skeleton, Switch } from "@openmers/ui"
import { Code, Globe } from "@openmers/ui/icons"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { LinkRow, LinkRows } from "../../components/LinkRows"
import { EmptyCard, SettingsPage, SettingsSection, SwitchRow } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { NotFound } from "../shell/NotFound"
import { PixelDialog } from "./PixelDialog"
import { isPixelKind, PIXEL_KINDS } from "./pixelKinds"
import { useSaveEvents } from "./useSaveEvents"

const MAX_PIXELS = 10
const EVENTS =
  "page_viewed, product_viewed, collection_viewed, search_submitted, product_added_to_cart, cart_viewed, checkout_started, checkout_completed"

const linkTo = (pixel: string) => ({
  to: "/settings/customer-events/$pixel" as const,
  params: { pixel },
})

/** Settings → Customer events. `pixel` is a saved one, or a kind to add. */
export function CustomerEventsPage({ pixel }: { pixel?: string }) {
  const canWrite = usePermissions().can("settings:write")
  const query = useQuery(rpc.admin.customerEvents.get.queryOptions())
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <Skeleton className="h-96 w-full" />
  const events = query.data
  const pixels = events.pixels ?? []
  const canAdd = canWrite && pixels.length < MAX_PIXELS
  const saved = pixels.find(({ id }) => id === pixel)
  const kind = pixel && canAdd && isPixelKind(pixel) ? pixel : undefined
  if (pixel && !saved && !kind) return <NotFound />

  return (
    <>
      {saved || kind ? (
        <PixelDialog key={pixel} events={events} saved={saved} kind={kind} canWrite={canWrite} />
      ) : null}
      <SettingsPage
        inert={pixel !== undefined}
        title={m.customer_events()}
        hint={m.tell_your_measuring_and_advertising_services_what_visitors({ events: EVENTS })}
      >
        <SettingsSection title={m.visitor_consent()}>
          <Consent events={events} canWrite={canWrite} />
        </SettingsSection>
        <SettingsSection
          title={m.pixels()}
          action={
            canAdd
              ? (Object.keys(PIXEL_KINDS) as Pixel["kind"][]).map((item) => (
                  <Link
                    key={item}
                    {...linkTo(item)}
                    className={buttonVariants({ size: "small", variant: "secondary" })}
                  >
                    {m.add_3({ label: PIXEL_KINDS[item] })}
                  </Link>
                ))
              : null
          }
        >
          {pixels.length === 0 ? (
            <EmptyCard>{m.no_pixels_yet()}</EmptyCard>
          ) : (
            <PixelRows events={events} pixels={pixels} canWrite={canWrite} />
          )}
        </SettingsSection>
      </SettingsPage>
    </>
  )
}

function Consent({ events, canWrite }: { events: CustomerEvents; canWrite: boolean }) {
  const save = useSaveEvents()
  const checked = save.isPending ? save.variables.askConsent : events.askConsent
  return (
    <Container className="flex flex-col gap-3">
      <SwitchRow
        label={m.ask_visitors_before_anything_is_measured()}
        hint={checked ? m.a_cookie_notice_shows_once_a_pixel_is() : null}
        checked={checked}
        disabled={!canWrite || save.isPending}
        onChange={(askConsent) => save.mutate({ ...events, askConsent })}
      />
      {checked ? null : <Alert variant="warning">{m.pixels_run_at_once_the_law_of_the()}</Alert>}
    </Container>
  )
}

function PixelRows({
  events,
  pixels,
  canWrite,
}: {
  events: CustomerEvents
  pixels: Pixel[]
  canWrite: boolean
}) {
  const save = useSaveEvents()
  const shown = (save.isPending && save.variables.pixels) || pixels
  return (
    <LinkRows label={m.pixels()}>
      {shown.map((pixel) => (
        <LinkRow
          key={pixel.id}
          link={linkTo(pixel.id)}
          icon={pixel.kind === "custom" ? Code : Globe}
          title={pixel.name}
          hint={[
            PIXEL_KINDS[pixel.kind],
            ...(pixel.kind === "custom" ? [] : [pixel.tag]),
            pixel.purpose === "marketing" ? m.marketing() : m.analytics(),
          ].join(" · ")}
          end={
            <Switch
              aria-label={m.enable_3({ label: pixel.name })}
              checked={pixel.enabled}
              disabled={!canWrite || save.isPending}
              onCheckedChange={(enabled) =>
                save.mutate({
                  ...events,
                  pixels: pixels.map((item) =>
                    item.id === pixel.id ? { ...item, enabled } : item,
                  ),
                })
              }
            />
          }
        />
      ))}
    </LinkRows>
  )
}
