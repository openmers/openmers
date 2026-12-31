import {
  Alert,
  buttonVariants,
  Container,
  SkeletonCard,
  StatusBadge,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Text,
} from "@openmers/ui"
import { Plus, Zap } from "@openmers/ui/icons"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { LinkRow, LinkRows } from "../../components/LinkRows"
import { EmptyCard, SettingsPage } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { FiguresBar, rateText, salesText } from "./FiguresBar"
import { type Automation, TRIGGERS } from "./triggers"

/** Promotions → Automations: messages that go out by themselves, and what they brought. */
export function AutomationsPage() {
  const { can } = usePermissions()
  const query = useQuery(rpc.admin.automations.list.queryOptions({ input: {} }))
  const stock = useQuery({
    ...rpc.admin.backInStock.settings.get.queryOptions(),
    enabled: can("settings:read"),
  })
  const items = query.data?.items ?? []
  const create = can("customers:write") ? (
    <Link to="/automations/new" className={buttonVariants({ size: "small" })}>
      <Plus aria-hidden />
      {m.aut_new()}
    </Link>
  ) : null
  return (
    <SettingsPage
      title={m.automations()}
      hint={m.e_mails_that_go_out_by_themselves_when()}
      action={items.length > 0 ? create : null}
      wide
    >
      {query.error ? (
        <Alert variant="error">{toApiError(query.error).message}</Alert>
      ) : !query.data ? (
        <SkeletonCard className="h-48" />
      ) : items.length === 0 ? (
        <EmptyCard icon={Zap} title={m.aut_none()} description={m.aut_none_hint()}>
          {create}
        </EmptyCard>
      ) : (
        <Results items={items} />
      )}
      {stock.data ? (
        <LinkRows>
          <LinkRow
            link={{ to: "/settings/back-in-stock" }}
            title={m.say_that_a_product_is_back()}
            hint={m.to_shoppers_who_asked_to_be_told()}
            end={<OnBadge on={stock.data.enabled} />}
          />
        </LinkRows>
      ) : null}
    </SettingsPage>
  )
}

export function OnBadge({ on }: { on: boolean }) {
  return <StatusBadge color={on ? "green" : "grey"}>{on ? m.on() : m.off()}</StatusBadge>
}

function Results({ items }: { items: Automation[] }) {
  const sales = new Map<string, number>()
  for (const { figures } of items)
    for (const { currency, amount } of figures.sales)
      sales.set(currency, (sales.get(currency) ?? 0) + amount)
  const sum = (key: "sent" | "clicks" | "orders") =>
    items.reduce((total, { figures }) => total + figures[key], 0)
  return (
    <div className="flex flex-col gap-4">
      <Text size="small" className="text-muted-foreground">
        {m.last_30_days()}
      </Text>
      <FiguresBar
        figures={{
          sent: sum("sent"),
          clicks: sum("clicks"),
          orders: sum("orders"),
          sales: [...sales].map(([currency, amount]) => ({ currency, amount })),
        }}
      />
      <Container>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell>{m.automation()}</TableHeaderCell>
              <TableHeaderCell>{m.status()}</TableHeaderCell>
              <TableHeaderCell className="text-end">{m.sent()}</TableHeaderCell>
              <TableHeaderCell className="text-end">{m.aut_click_rate()}</TableHeaderCell>
              <TableHeaderCell className="text-end">{m.orders()}</TableHeaderCell>
              <TableHeaderCell className="text-end">{m.aut_sales()}</TableHeaderCell>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map(({ id, name, trigger, enabled, figures, messages }) => (
              <TableRow key={id}>
                <TableCell>
                  <div className="flex flex-col py-2">
                    <Link
                      to="/automations/$automationId"
                      params={{ automationId: id }}
                      className="font-medium hover:underline"
                    >
                      {name}
                    </Link>
                    <Text size="small" className="text-muted-foreground">
                      {TRIGGERS[trigger].label} · {m.aut_messages({ count: messages.length })}
                    </Text>
                  </div>
                </TableCell>
                <TableCell>
                  <OnBadge on={enabled} />
                </TableCell>
                <TableCell className="text-end tabular-nums">{figures.sent}</TableCell>
                <TableCell className="text-end tabular-nums">
                  {rateText(figures.clicks, figures.sent)}
                </TableCell>
                <TableCell className="text-end tabular-nums">{figures.orders}</TableCell>
                <TableCell className="text-end tabular-nums">{salesText(figures)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Container>
    </div>
  )
}
