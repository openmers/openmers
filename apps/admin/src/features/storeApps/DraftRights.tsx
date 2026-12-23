import { Badge, Container, formatMoney, Heading, Text } from "@openmers/ui"
import type { DraftReview } from "./types"

/** What the app may do and when it runs, read from its manifest rather than from anyone's summary. */
export function DraftRights({ review }: { review: DraftReview }) {
  const { added, removed, kept } = review.permissions
  const { orderInfo, mail, credit } = review.buyers
  const none = added.length + removed.length + kept.length === 0 && !orderInfo && !mail && !credit
  return (
    <Container className="flex flex-col gap-3">
      <Heading level="h2">What it may do</Heading>
      {none ? <Text size="small">Nothing in the shop; it only keeps its own data.</Text> : null}
      <Rights label="New" color="orange" permissions={added} />
      <Rights label="As before" color="grey" permissions={kept} />
      <Rights label="Given up" color="green" permissions={removed} />
      {orderInfo ? (
        <Text size="small">It may write lines on orders that their buyers see.</Text>
      ) : null}
      {mail ? <Text size="small">It may send e-mail to buyers in the shop's name.</Text> : null}
      {credit ? (
        <Text size="small">
          It may give customers store credit, one customer at most{" "}
          {formatMoney(credit.dailyMax, credit.currency)} a day.
        </Text>
      ) : null}
      {review.services.length > 0 ? (
        <>
          <Heading level="h2">Which services it talks to</Heading>
          <ul className="txt-compact-small flex flex-col gap-1">
            {review.services.map(({ host, key }) => (
              <li key={`${host} ${key}`}>
                {host}
                {key ? `, with your saved key ${key}` : null}
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <Heading level="h2">When it runs</Heading>
      <ul className="txt-compact-small flex flex-col gap-1">
        {review.hasPage ? <li>When someone opens its page</li> : null}
        {review.storefront?.functions.map((run) => (
          <li key={run}>Whenever a visitor of the shop asks for it: {run}</li>
        ))}
        {review.events.map(({ on, run }) => (
          <li key={`${on} ${run}`}>
            After {on}: {run}
          </li>
        ))}
        {review.schedules.map(({ cron, run }) => (
          <li key={`${cron} ${run}`}>
            On the schedule {cron}, in the shop's time zone: {run}
          </li>
        ))}
        {review.checkout?.rule ? <li>Before every order: {review.checkout.rule}</li> : null}
        {!review.hasPage &&
        !review.storefront &&
        !review.checkout?.rule &&
        review.events.length + review.schedules.length === 0 ? (
          <li>Never yet: it has no page, event or schedule</li>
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
        <Badge key={permission} size="2xsmall" color={props.color}>
          {permission}
        </Badge>
      ))}
    </div>
  )
}
