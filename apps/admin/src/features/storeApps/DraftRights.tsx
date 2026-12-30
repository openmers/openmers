import { Badge, Container, formatMoney, Heading, Text } from "@openmers/ui"
import { useQueryClient } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { ServiceKeyForm } from "../serviceKeys/ServiceKeyForm"
import { keysOf } from "./keysOf"
import type { DraftReview } from "./types"

/** What the app may do and when it runs, read from its manifest rather than from anyone's summary. */
export function DraftRights({ review, live }: { review: DraftReview; live?: boolean }) {
  const { added, removed, kept } = live
    ? // what is live is neither new nor given up
      { added: [], removed: [], kept: [...review.permissions.kept, ...review.permissions.added] }
    : review.permissions
  const { orderInfo, mail, credit } = review.buyers
  const { sms } = review
  const none =
    added.length + removed.length + kept.length === 0 && !orderInfo && !mail && !credit && !sms
  return (
    <Container className="flex flex-col gap-3">
      <Heading level="h2">{m.what_it_may_do()}</Heading>
      {none ? <Text size="small">{m.nothing_in_the_shop_it_only_keeps_its()}</Text> : null}
      <Rights label={m.new()} color="orange" permissions={added} />
      <Rights label={live ? m.permissions() : m.as_before()} color="grey" permissions={kept} />
      <Rights label={m.given_up()} color="green" permissions={removed} />
      {orderInfo ? <Text size="small">{m.it_may_write_lines_on_orders_that_their()}</Text> : null}
      {mail ? <Text size="small">{m.it_may_send_e_mail_to_buyers_in()}</Text> : null}
      {sms ? <Text size="small">{m.app_sends_sms()}</Text> : null}
      {credit ? (
        <Text size="small">
          {m.it_may_give_customers_store_credit_one_customer({
            dailyMax: formatMoney(credit.dailyMax, credit.currency),
          })}
        </Text>
      ) : null}
      {review.services.length > 0 ? (
        <>
          <Heading level="h2">{m.which_services_it_talks_to()}</Heading>
          <ul className="text-sm flex flex-col gap-1">
            {review.services.map(({ host, key, label }) => (
              <li key={`${host} ${key}`}>
                {host}
                {key ? m.with_your_saved_key({ key: label ?? key }) : null}
              </li>
            ))}
          </ul>
          <MissingKeys review={review} />
        </>
      ) : null}
      <Heading level="h2">{m.when_it_runs()}</Heading>
      <ul className="text-sm flex flex-col gap-1">
        {review.hasPage ? <li>{m.when_someone_opens_its_page()}</li> : null}
        {review.storefront?.functions.map((run) => (
          <li key={run}>{m.whenever_a_visitor_of_the_shop_asks_for({ run })}</li>
        ))}
        {review.events.map(({ on, run }) => (
          <li key={`${on} ${run}`}>{m.after({ on, run })}</li>
        ))}
        {review.schedules.map(({ cron, run }) => (
          <li key={`${cron} ${run}`}>{m.on_the_schedule_in_the_shops_time_zone({ cron, run })}</li>
        ))}
        {review.checkout?.rule ? (
          <li>{m.before_every_order({ rule: review.checkout.rule })}</li>
        ) : null}
        {!review.hasPage &&
        !review.storefront &&
        !review.checkout?.rule &&
        review.events.length + review.schedules.length === 0 ? (
          <li>{m.never_yet_it_has_no_page_event_or()}</li>
        ) : null}
      </ul>
    </Container>
  )
}

function Rights(props: {
  label: string
  color: "orange" | "grey" | "green"
  permissions: string[]
}) {
  if (props.permissions.length === 0) return null
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Text size="small" weight="plus" className="w-24">
        {props.label}
      </Text>
      {props.permissions.map((permission) => (
        <Badge key={permission} color={props.color}>
          {permission}
        </Badge>
      ))}
    </div>
  )
}

/** Asks for the keys its services still need; each may go only to the hosts the draft names for it. */
function MissingKeys({ review }: { review: DraftReview }) {
  const { canGlobal } = usePermissions()
  const queryClient = useQueryClient()
  if (review.status !== "open" || !canGlobal("apps:write")) return null
  // the others can be typed in once the app is live
  const missing = keysOf(review.services).filter(({ ready, optional }) => !ready && !optional)
  return missing.map(({ name, label, hosts }) => (
    <ServiceKeyForm
      key={name}
      name={name}
      label={label}
      hosts={hosts}
      onSaved={() => queryClient.invalidateQueries({ queryKey: rpc.admin.storeApps.key() })}
    />
  ))
}
