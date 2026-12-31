import { Alert, buttonVariants, Heading, SkeletonCard, StatusBadge, Text } from "@openmers/ui"
import { CreditCard, Plus } from "@openmers/ui/icons"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { CursorPager } from "../../components/CursorPager"
import { LinkRow, LinkRows } from "../../components/LinkRows"
import { EmptyCard } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { useCursorPages } from "../../lib/useCursorPages"
import { m } from "../../paraglide/messages.js"
import { PageContainer } from "../shell/PageContainer"
import { findHandler, usePaymentHandlers } from "./paymentHandlers"

export const PAYMENT_METHODS_PAGE_SIZE = 20

/** Settings → Payments: the methods of the active channel in the order buyers see them. */
export function PaymentMethodsPage() {
  const pages = useCursorPages(PAYMENT_METHODS_PAGE_SIZE)
  const { can } = usePermissions()
  const { data: handlers = [] } = usePaymentHandlers()
  const query = useQuery({
    ...rpc.admin.paymentMethods.list.queryOptions({
      input: { cursor: pages.cursor, limit: PAYMENT_METHODS_PAGE_SIZE },
    }),
    placeholderData: keepPreviousData,
  })
  const create = can("settings:write") ? (
    <Link to="/settings/payments/new" className={buttonVariants({ size: "small" })}>
      <Plus aria-hidden />
      {m.new_payment_method()}
    </Link>
  ) : null
  return (
    <PageContainer>
      <div className="flex flex-wrap items-center gap-2">
        <Heading level="h1" className="me-auto">
          {m.payment_methods()}
        </Heading>
        {query.data?.items.length === 0 ? null : create}
      </div>
      {query.error ? (
        <Alert variant="error">{toApiError(query.error).message}</Alert>
      ) : !query.data ? (
        <SkeletonCard className="h-48" />
      ) : query.data.items.length === 0 ? (
        <EmptyCard
          icon={CreditCard}
          title={m.no_payment_methods()}
          description={m.no_payment_methods_hint()}
        >
          {create}
        </EmptyCard>
      ) : (
        <LinkRows>
          {query.data.items.map(({ code, name, handlerCode, enabled }) => (
            <LinkRow
              key={code}
              link={{
                to: "/settings/payments/$paymentMethodCode",
                params: { paymentMethodCode: code },
              }}
              title={name}
              hint={findHandler(handlers, handlerCode)?.label ?? handlerCode}
              end={
                <StatusBadge color={enabled ? "green" : "grey"}>
                  {enabled ? m.enabled() : m.disabled()}
                </StatusBadge>
              }
            />
          ))}
        </LinkRows>
      )}
      <CursorPager pages={pages} nextCursor={query.data?.nextCursor} />
    </PageContainer>
  )
}
