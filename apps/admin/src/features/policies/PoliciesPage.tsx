import { Alert, Badge, Heading, Skeleton, StatusBadge, Text } from "@openmers/ui"
import { ChevronRight } from "@openmers/ui/icons"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { NotFound } from "../shell/NotFound"
import { PolicyDialog } from "./PolicyDialog"
import { POLICIES } from "./policyRoles"

const CARD = "overflow-hidden squircle rounded-(--radius-card) bg-card shadow-(--elevation-card)"
const ROW = "flex items-center gap-3 px-4 hover:bg-muted"

/** Settings → Policies: the return rules and every written policy with whether it is published. */
export function PoliciesPage({ role: openRole }: { role?: string }) {
  const { can } = usePermissions()
  const policies = useQuery(rpc.admin.pages.policies.list.queryOptions())
  const rules = useQuery({
    ...rpc.admin.returns.settings.get.queryOptions(),
    enabled: can("settings:read"),
  })

  if (policies.error) return <Alert variant="error">{toApiError(policies.error).message}</Alert>
  if (!policies.data) return <Skeleton className="h-96 w-full" />
  const { items } = policies.data
  const open = POLICIES.find(({ role }) => role === openRole)
  if (openRole && !open) return <NotFound />

  return (
    <>
      {open ? <PolicyDialog key={open.role} kind={open} /> : null}
      <div inert={open !== undefined} className="mx-auto flex w-full max-w-3xl flex-col gap-8">
        <Heading level="h1">{m.policies()}</Heading>
        {rules.data ? (
          <section className="flex flex-col gap-3">
            <Title
              title={m.return_and_cancellation_rules()}
              text={m.set_conditions_and_fees_for_return_requests()}
            />
            <div className={CARD}>
              <Link to="/settings/returns" className={`${ROW} py-4`}>
                <Text size="small" weight="plus" className="flex-1">
                  {m.default_rules()}
                </Text>
                <Badge>
                  {rules.data.customerCanRequest
                    ? m.days_to_return({ maxDays: rules.data.maxDays })
                    : m.customers_cannot_ask_for_returns()}
                </Badge>
                <ChevronRight aria-hidden />
              </Link>
            </div>
          </section>
        ) : null}
        <section className="flex flex-col gap-3">
          <Title
            title={m.written_policies()}
            text={m.policies_appear_in_the_footer_of_your_shop()}
          />
          <ul className={CARD}>
            {POLICIES.map(({ role, label, icon: Icon }) => {
              const policy = items.find((item) => item.role === role)
              const live = policy?.page?.live
              return (
                <li key={role} className="group">
                  <Link to="/settings/policies/$role" params={{ role }} className={ROW}>
                    <Icon aria-hidden className="text-muted-foreground" />
                    <span className="flex flex-1 items-center gap-3 border-b border-border py-3 group-last:border-b-0">
                      <Text size="small" className="flex-1">
                        {label}
                      </Text>
                      {policy?.required && !live ? (
                        <StatusBadge color="orange">{m.required()}</StatusBadge>
                      ) : null}
                      {policy?.automated ? <Badge>{m.automated()}</Badge> : null}
                      {live ? (
                        <StatusBadge color="green">{m.published()}</StatusBadge>
                      ) : (
                        <Badge>{policy?.page ? m.not_visible() : m.no_policy_set()}</Badge>
                      )}
                      <ChevronRight aria-hidden />
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
          <Text size="small" className="text-muted-foreground">
            {m.the_starting_texts_are_not_legal_advice_you()}
          </Text>
        </section>
      </div>
    </>
  )
}

function Title({ title, text }: { title: string; text: string }) {
  return (
    <div className="flex flex-col gap-1">
      <Heading level="h2">{title}</Heading>
      <Text size="small" className="text-muted-foreground">
        {text}
      </Text>
    </div>
  )
}
