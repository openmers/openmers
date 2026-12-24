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
        <Heading level="h2">Automations</Heading>
        <Text size="small" className="text-muted-foreground">
          E-mails that go out by themselves when a customer does something. Marketing e-mails reach
          only customers who agreed to them.
        </Text>
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHeaderCell>Automation</TableHeaderCell>
            <TableHeaderCell>When</TableHeaderCell>
            <TableHeaderCell>Status</TableHeaderCell>
            <TableHeaderCell className="text-right">Sent</TableHeaderCell>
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
                  aria-label={`Edit ${AUTOMATION_KINDS[item.kind].name}`}
                  onClick={() => setEditing(item.kind)}
                >
                  Edit
                </Button>
              ) : null}
            </Row>
          ))}
          {cart.data ? (
            <Row
              name="Remind of an abandoned cart"
              description="To customers who left something in their cart."
              when={`${cart.data.delayHours} hours after the cart was last changed`}
              enabled={cart.data.enabled}
            >
              <Link
                to="/settings/cart-reminder"
                className={buttonVariants({ size: "small", variant: "secondary" })}
              >
                Settings
              </Link>
            </Row>
          ) : null}
          {stock.data ? (
            <Row
              name="Say that a product is back"
              description="To shoppers who asked to be told."
              when="When it is in stock again"
              enabled={stock.data.enabled}
            >
              <Link
                to="/settings/back-in-stock"
                className={buttonVariants({ size: "small", variant: "secondary" })}
              >
                Settings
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
          {props.enabled ? "On" : "Off"}
        </StatusBadge>
      </TableCell>
      <TableCell className="text-right tabular-nums">{props.sent ?? "—"}</TableCell>
      <TableCell className="text-right">{props.children}</TableCell>
    </TableRow>
  )
}
