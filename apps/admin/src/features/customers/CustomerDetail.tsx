import {
  Alert,
  Badge,
  Container,
  Heading,
  Hint,
  Skeleton,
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
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { formatDate, formatMoney } from "../../lib/format"
import { usePermissions } from "../../lib/permissions"
import { statusLabel } from "../../lib/statusLabel"
import { RecordFieldsCard } from "../customFields/RecordFieldsCard"
import { OrderCreateDialog } from "../orders/OrderCreateDialog"
import { PageColumns } from "../shell/PageColumns"
import { PageContainer } from "../shell/PageContainer"
import { usePageTitle } from "../shell/usePageTitle"
import { CustomerAnonymizeAction } from "./CustomerAnonymizeAction"
import { CustomerBounceAction } from "./CustomerBounceAction"
import { CustomerContact } from "./CustomerContact"
import { CustomerCredit } from "./CustomerCredit"
import { CustomerErasure } from "./CustomerErasure"
import { CustomerExportAction } from "./CustomerExportAction"
import { CustomerNotes } from "./CustomerNotes"
import { CustomerStateAction } from "./CustomerStateAction"
import { CustomerTags } from "./CustomerTags"
import { MergeCustomerAction } from "./MergeCustomerAction"

/** Customer profile with recent orders plus a destructive, irreversible GDPR anonymization. */
export function CustomerDetail({ id }: { id: string }) {
  const query = useQuery(rpc.admin.customers.get.queryOptions({ input: { id } }))
  const preferredCustomer = query.data?.customer
  const pageTitle = preferredCustomer
    ? [preferredCustomer.firstName, preferredCustomer.lastName].filter(Boolean).join(" ") ||
      preferredCustomer.email
    : null
  usePageTitle(pageTitle)
  const { can } = usePermissions()
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <Skeleton className="h-48 w-full" />

  const { customer, manageable } = query.data
  const merged =
    customer.state === "merged" ||
    (customer as { mergedInto?: number | string | null }).mergedInto != null
  const canChangeState = !merged && (customer.state === "active" || customer.state === "disabled")
  const name = [customer.firstName, customer.lastName].filter(Boolean).join(" ") || customer.email
  const money = (minor: number) => formatMoney(minor, customer.currency)
  const facts: [string, string][] = [
    // The contact card shows these in full.
    ...(can("customers:read_pii") && customer.state !== "anonymized"
      ? []
      : ([
          ["Email", customer.email],
          ["Phone", customer.phone ?? "-"],
        ] satisfies [string, string][])),
    ["Status", statusLabel(customer.state)],
    ["Created", formatDate(customer.createdAt)],
    ["Groups", customer.groups.length > 0 ? customer.groups.join(", ") : "-"],
    ["Addresses", String(customer.addressCount)],
    ["Default addresses", String(customer.defaultAddressCount)],
    ["Orders", String(customer.orderCount)],
    ["Lifetime paid", money(customer.paidTotal)],
  ]

  return (
    <PageContainer>
      <Container className="flex flex-wrap items-center gap-3">
        <Heading level="h1">{name}</Heading>
        <Badge size="2xsmall">{statusLabel(customer.state)}</Badge>
        {customer.state !== "anonymized" ? (
          <div className="ml-auto flex gap-2">
            <CustomerExportAction id={customer.id} />
            {manageable ? (
              <>
                <CustomerBounceAction id={customer.id} emailBouncedAt={customer.emailBouncedAt} />
                {customer.state === "active" && !merged ? (
                  <MergeCustomerAction id={customer.id} />
                ) : null}
                {canChangeState ? (
                  <CustomerStateAction id={customer.id} state={customer.state} />
                ) : null}
                {canChangeState ? (
                  <CustomerAnonymizeAction id={customer.id} state={customer.state} />
                ) : null}
              </>
            ) : null}
          </div>
        ) : null}
        {can("customers:write") && !manageable ? (
          <Text size="small" className="w-full text-muted-foreground">
            This customer also belongs to channels you cannot manage.
          </Text>
        ) : null}
      </Container>
      <PageColumns
        main={
          <>
            <Container>
              <div className="mb-2 flex flex-wrap items-center gap-3">
                <Heading level="h3">Last orders</Heading>
                {customer.orderCount > customer.lastOrders.length ? (
                  <Link
                    to="/orders"
                    search={{ customer: customer.id }}
                    className="txt-compact-small hover:underline"
                  >
                    See all {customer.orderCount}
                  </Link>
                ) : null}
                {can("orders:write") && customer.state === "active" && !merged ? (
                  <div className="ml-auto">
                    <OrderCreateDialog forCustomer={{ id: customer.id, email: customer.email }} />
                  </div>
                ) : null}
              </div>
              {customer.lastOrders.length === 0 ? (
                <Hint>No orders yet.</Hint>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHeaderCell>Order</TableHeaderCell>
                      <TableHeaderCell>Placed</TableHeaderCell>
                      <TableHeaderCell>Status</TableHeaderCell>
                      <TableHeaderCell className="text-right">Total</TableHeaderCell>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {customer.lastOrders.map((order) => (
                      <TableRow key={order.id}>
                        <TableCell>
                          <Link
                            to="/orders/$orderId"
                            params={{ orderId: order.id }}
                            className="txt-compact-small-plus hover:underline"
                          >
                            {order.number}
                          </Link>
                        </TableCell>
                        <TableCell>{formatDate(order.placedAt)}</TableCell>
                        <TableCell>{statusLabel(order.state)}</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {money(order.totalGross)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </Container>
            {customer.state !== "anonymized" ? (
              <CustomerErasure
                id={customer.id}
                deletionRequestedAt={customer.deletionRequestedAt}
                legalHold={customer.legalHold}
                readOnly={!manageable}
              />
            ) : null}
            <CustomerCredit customerId={customer.id} readOnly={!manageable} />
          </>
        }
        aside={
          <>
            {customer.state !== "anonymized" ? (
              <CustomerContact id={customer.id} readOnly={!manageable || merged} />
            ) : null}
            <Container className="flex flex-col gap-1">
              <Heading level="h3">Profile</Heading>
              <dl className="grid grid-cols-2 gap-x-6 gap-y-1">
                {facts.map(([label, value]) => (
                  <div key={label} className="contents">
                    <dt>
                      <Text size="small">{label}</Text>
                    </dt>
                    <dd className="text-right">
                      <Text size="small">{value}</Text>
                    </dd>
                  </div>
                ))}
              </dl>
            </Container>
            <CustomerTags id={customer.id} tags={customer.tags} readOnly={!manageable} />
            <CustomerNotes customerId={customer.id} readOnly={!manageable} />
            <RecordFieldsCard entity="customer" id={customer.id} canWrite={manageable} />
          </>
        }
      />
    </PageContainer>
  )
}
