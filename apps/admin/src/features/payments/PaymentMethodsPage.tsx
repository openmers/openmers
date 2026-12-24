import { Alert, Button, Heading, Skeleton, StatusBadge, Text } from "@openmers/ui"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { CursorPager } from "../../components/CursorPager"
import { LinkRow, LinkRows } from "../../components/LinkRows"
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
  const navigate = useNavigate()
  const { can } = usePermissions()
  const { data: handlers = [] } = usePaymentHandlers()
  const query = useQuery({
    ...rpc.admin.paymentMethods.list.queryOptions({
      input: { cursor: pages.cursor, limit: PAYMENT_METHODS_PAGE_SIZE },
    }),
    placeholderData: keepPreviousData,
  })
  return (
    <PageContainer>
      <div className="flex flex-wrap items-center gap-2">
        <Heading level="h1" className="me-auto">
          {m.payment_methods()}
        </Heading>
        {can("settings:write") ? (
          <Button size="small" onClick={() => navigate({ to: "/settings/payments/new" })}>
            {m.new_payment_method()}
          </Button>
        ) : null}
      </div>
      {query.error ? (
        <Alert variant="error">{toApiError(query.error).message}</Alert>
      ) : !query.data ? (
        <Skeleton className="h-48" />
      ) : query.data.items.length === 0 ? (
        <Text size="small" className="text-muted-foreground">
          {m.no_payment_methods()}. {m.methods_for_the_active_channel_appear_here()}
        </Text>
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
