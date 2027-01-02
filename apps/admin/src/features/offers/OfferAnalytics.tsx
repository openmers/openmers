import {
  Container,
  Metric,
  MetricLabel,
  MetricsBar,
  MetricValue,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Text,
} from "@openmers/ui"
import { formatPercent } from "../../lib/format"
import { m } from "../../paraglide/messages.js"
import type { Offer } from "./kinds"

const rate = (part: number, whole: number) =>
  whole === 0 ? "–" : formatPercent((part / whole) * 100)

/** What came of it in the last 30 days. */
export function OfferAnalytics({ offer: { kind, stats } }: { offer: Offer }) {
  const { views, clicks, closes, signups, answers = [] } = stats
  const metrics =
    kind === "popup"
      ? [
          { label: m.offers_views(), value: String(views) },
          { label: m.offers_signups(), value: String(signups) },
          { label: m.offers_rate_signup(), value: rate(signups, views) },
          { label: m.offers_closes(), value: String(closes) },
        ]
      : [
          { label: m.offers_views(), value: String(views) },
          { label: m.offers_yes_rate(), value: String(clicks) },
          { label: m.offers_rate_click(), value: rate(clicks, views) },
        ]
  const said = answers.filter(({ accepted, declined }) => accepted + declined > 0)
  return (
    <Container className="flex flex-col gap-4">
      <Text size="small" weight="plus">
        {m.last_30_days()}
      </Text>
      <MetricsBar aria-label={m.last_30_days()}>
        {metrics.map(({ label, value }) => (
          <Metric key={label}>
            <MetricLabel>{label}</MetricLabel>
            <MetricValue>{value}</MetricValue>
          </Metric>
        ))}
      </MetricsBar>
      {said.length > 0 ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell>{m.offers_tab_offers()}</TableHeaderCell>
              <TableHeaderCell>{m.offers_flow_yes()}</TableHeaderCell>
              <TableHeaderCell>{m.offers_flow_no()}</TableHeaderCell>
              <TableHeaderCell>{m.offers_yes_rate()}</TableHeaderCell>
            </TableRow>
          </TableHeader>
          <TableBody>
            {answers.map(({ accepted, declined }, index) =>
              accepted + declined > 0 ? (
                // biome-ignore lint/suspicious/noArrayIndexKey: the place is what it is known by
                <TableRow key={index}>
                  <TableCell>{m.offers_flow_offer({ number: index + 1 })}</TableCell>
                  <TableCell>{accepted}</TableCell>
                  <TableCell>{declined}</TableCell>
                  <TableCell>{rate(accepted, accepted + declined)}</TableCell>
                </TableRow>
              ) : null,
            )}
          </TableBody>
        </Table>
      ) : null}
      {views === 0 ? (
        <Text size="small" className="text-muted-foreground">
          {m.offers_no_analytics()}
        </Text>
      ) : null}
    </Container>
  )
}
