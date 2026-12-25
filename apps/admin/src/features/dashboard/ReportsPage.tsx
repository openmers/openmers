import { Alert, Container, Heading, Skeleton, Text } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { BreakdownSection } from "./BreakdownSection"
import { ExportSection } from "./ExportSection"
import { LiveCard } from "./LiveCard"
import { LowStockSection } from "./LowStockSection"
import { NewReturningSection } from "./NewReturningSection"
import { PaymentMethodsSection } from "./PaymentMethodsSection"
import { ProfitSection } from "./ProfitSection"
import { RebuildButton } from "./RebuildButton"
import { RecentOrders } from "./RecentOrders"
import { SalesChart } from "./SalesChart"
import { SearchesSection } from "./SearchesSection"
import { StatCards } from "./StatCards"
import { TaxSummarySection } from "./TaxSummarySection"
import { TopCustomersSection } from "./TopCustomersSection"
import { TopProductsTable } from "./TopProductsTable"
import { useReportRange } from "./useReportRange"
import { VisitsSection } from "./VisitsSection"

/** `/reports`: channel-scoped sales overview, top products, recent orders and a summary rebuild. */
export function ReportsPage() {
  const { can } = usePermissions()
  const canOrders = can("orders:read")
  const canRebuild = can("settings:write")

  const { range, today, selector } = useReportRange()

  const overview = useQuery({
    ...rpc.admin.reports.overview.queryOptions({ input: range }),
  })
  const topProducts = useQuery({
    ...rpc.admin.reports.topProducts.queryOptions({ input: range }),
  })
  const taxSummary = useQuery({
    ...rpc.admin.reports.taxSummary.queryOptions({ input: range }),
  })

  const recentOrders = canOrders ? (
    <Container className="flex flex-col gap-3">
      <Heading level="h2">{m.recent_orders()}</Heading>
      <RecentOrders />
    </Container>
  ) : null

  return (
    <div className="flex flex-col gap-4">
      <Container className="flex flex-wrap items-start justify-between gap-3">
        <Heading level="h1">{m.reports()}</Heading>
        {selector}
      </Container>

      {overview.error ? (
        <Alert variant="error" role="alert">
          {toApiError(overview.error).message}
        </Alert>
      ) : !overview.data ? (
        <Skeleton className="h-40 w-full" />
      ) : overview.data.currencies.length === 0 ? (
        <Alert variant="info">{m.no_sales_in_this_period()}</Alert>
      ) : (
        overview.data.currencies.map((row) => (
          <Container key={row.currency} className="flex flex-col gap-4">
            <Heading level="h2">{row.currency}</Heading>
            <StatCards currency={row.currency} current={row.current} previous={row.previous} />
            <SalesChart currency={row.currency} days={row.days} />
          </Container>
        ))
      )}

      <LiveCard />

      <VisitsSection range={range} />

      <SearchesSection range={range} />

      <ProfitSection range={range} />

      <BreakdownSection range={range} />

      {recentOrders}

      <Container className="flex flex-col gap-3">
        <Heading level="h2">{m.top_products()}</Heading>
        {topProducts.error ? (
          <Alert variant="error" role="alert">
            {toApiError(topProducts.error).message}
          </Alert>
        ) : !topProducts.data ? (
          <Skeleton className="h-32 w-full" />
        ) : topProducts.data.currencies.length === 0 ? (
          <Text size="small" className="text-muted-foreground">
            {m.no_product_sales_in_this_period()}
          </Text>
        ) : (
          topProducts.data.currencies.map((row) => (
            <div key={row.currency} className="flex flex-col gap-2">
              <Text weight="plus">{row.currency}</Text>
              <TopProductsTable currency={row.currency} items={row.items} />
            </div>
          ))
        )}
      </Container>

      <TopCustomersSection range={range} />

      <PaymentMethodsSection range={range} />

      <NewReturningSection range={range} />

      <LowStockSection />

      {taxSummary.error ? (
        <Alert variant="error" role="alert">
          {toApiError(taxSummary.error).message}
        </Alert>
      ) : !taxSummary.data ? (
        <Skeleton className="h-32 w-full" />
      ) : (
        <TaxSummarySection currencies={taxSummary.data.currencies} range={range} />
      )}

      <ExportSection today={today} />

      {canRebuild ? (
        <Container>
          <RebuildButton />
        </Container>
      ) : null}
    </div>
  )
}
