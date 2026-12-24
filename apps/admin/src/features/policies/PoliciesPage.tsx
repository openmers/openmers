import { Alert, Badge, Heading, Skeleton, StatusBadge, Text } from "@openmers/ui"
import { ChevronRight } from "@openmers/ui/icons"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { NotFound } from "../shell/NotFound"
import { PolicyDialog } from "./PolicyDialog"
import { POLICIES } from "./policyRoles"

const CARD = "overflow-hidden rounded-xl bg-card shadow-elevation-card-rest"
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
        <Heading level="h1">Policies</Heading>
        {rules.data ? (
          <section className="flex flex-col gap-3">
            <Title
              title="Return and cancellation rules"
              text="Set conditions and fees for return requests"
            />
            <div className={CARD}>
              <Link to="/settings/returns" className={`${ROW} py-4`}>
                <Text size="small" weight="plus" className="flex-1">
                  Default rules
                </Text>
                <Badge size="2xsmall">
                  {rules.data.customerCanRequest
                    ? `${rules.data.maxDays} days to return`
                    : "Customers cannot ask for returns"}
                </Badge>
                <ChevronRight aria-hidden />
              </Link>
            </div>
          </section>
        ) : null}
        <section className="flex flex-col gap-3">
          <Title
            title="Written policies"
            text="Policies appear in the footer of your shop and at the checkout"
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
                        <StatusBadge color="orange">Required</StatusBadge>
                      ) : null}
                      {policy?.automated ? <Badge size="2xsmall">Automated</Badge> : null}
                      {live ? (
                        <StatusBadge color="green">Published</StatusBadge>
                      ) : (
                        <Badge size="2xsmall">
                          {policy?.page ? "Not visible" : "No policy set"}
                        </Badge>
                      )}
                      <ChevronRight aria-hidden />
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
          <Text size="small" className="text-muted-foreground">
            The starting texts are not legal advice. You are responsible for making sure your
            policies are correct and follow the law.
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
