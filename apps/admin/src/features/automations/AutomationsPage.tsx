import {
  Alert,
  Button,
  buttonVariants,
  Container,
  Heading,
  Skeleton,
  StatusBadge,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Text,
} from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { AutomationForm } from "./AutomationForm"
import { AUTOMATION_KINDS, type Automation, waitText } from "./automationKinds"

/** E-mails that go out by themselves: the shop's own texts, and the two that have their own settings. */
export function AutomationsPage() {
  const { can } = usePermissions()
  const settings = can("settings:read")
  const query = useQuery(rpc.admin.automations.list.queryOptions())
  const cart = useQuery({ ...rpc.admin.carts.reminder.get.queryOptions(), enabled: settings })
  const stock = useQuery({
    ...rpc.admin.backInStock.settings.get.queryOptions(),
    enabled: settings,
  })
  const [editing, setEditing] = useState<Automation["kind"]>()

  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <Skeleton className="h-24 w-full" />
  const { items } = query.data
  const edited = items.find((item) => item.kind === editing)
  if (edited) return <AutomationForm automation={edited} onClose={() => setEditing(undefined)} />

  return (
    <Container className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <Heading level="h2">{m.automations()}</Heading>
        <Text size="small" className="text-muted-foreground">
          {m.e_mails_that_go_out_by_themselves_when()}
        </Text>
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHeaderCell>{m.automation()}</TableHeaderCell>
            <TableHeaderCell>{m.when()}</TableHeaderCell>
            <TableHeaderCell>{m.status()}</TableHeaderCell>
            <TableHeaderCell className="text-end">{m.sent()}</TableHeaderCell>
            <TableHeaderCell />
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((item) => (
            <Row
              key={item.kind}
              name={AUTOMATION_KINDS[item.kind].name}
              description={AUTOMATION_KINDS[item.kind].description}
              when={waitText(item)}
              enabled={item.enabled}
              sent={item.sentCount}
            >
              {can("customers:write") ? (
                <Button
                  type="button"
                  size="small"
                  variant="secondary"
                  aria-label={m.edit_2({ name: AUTOMATION_KINDS[item.kind].name })}
                  onClick={() => setEditing(item.kind)}
                >
                  {m.edit()}
                </Button>
              ) : null}
            </Row>
          ))}
          {cart.data ? (
            <Row
              name={m.remind_of_an_abandoned_cart()}
              description={m.to_customers_who_left_something_in_their_cart()}
              when={m.hours_after_the_cart_was_last_changed({ delayHours: cart.data.delayHours })}
              enabled={cart.data.enabled}
            >
              <Link
                to="/settings/cart-reminder"
                className={buttonVariants({ size: "small", variant: "secondary" })}
              >
                {m.settings()}
              </Link>
            </Row>
          ) : null}
          {stock.data ? (
            <Row
              name={m.say_that_a_product_is_back()}
              description={m.to_shoppers_who_asked_to_be_told()}
              when={m.when_it_is_in_stock_again()}
              enabled={stock.data.enabled}
            >
              <Link
                to="/settings/back-in-stock"
                className={buttonVariants({ size: "small", variant: "secondary" })}
              >
                {m.settings()}
              </Link>
            </Row>
          ) : null}
        </TableBody>
      </Table>
    </Container>
  )
}

function Row(props: {
  name: string
  description: string
  when: string
  enabled: boolean
  sent?: number
  children: React.ReactNode
}) {
  return (
    <TableRow>
      <TableCell>
        <div className="flex flex-col py-2">
          <Text size="small" weight="plus">
            {props.name}
          </Text>
          <Text size="small" className="text-muted-foreground">
            {props.description}
          </Text>
        </div>
      </TableCell>
      <TableCell>{props.when}</TableCell>
      <TableCell>
        <StatusBadge color={props.enabled ? "green" : "grey"}>
          {props.enabled ? m.on() : m.off()}
        </StatusBadge>
      </TableCell>
      <TableCell className="text-end tabular-nums">{props.sent ?? "—"}</TableCell>
      <TableCell className="text-end">{props.children}</TableCell>
    </TableRow>
  )
}
