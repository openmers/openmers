import { Alert, Container, Heading, Text } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"

type SetupStepKey =
  | "payment_method"
  | "shipping_method"
  | "product"
  | "tax"
  | "price_list"
  | "domain"
  | "email"

type StepRoute =
  | "/settings/payments"
  | "/settings/shipping"
  | "/products"
  | "/settings/tax"
  | "/settings/prices"
  | "/settings/channels"
  | "/settings/notifications"

type StepLink = { label: string; to: StepRoute }

/** Pending-step copy and the settings screen that fixes it; keys without a route render as text. */
const STEPS: Record<SetupStepKey, StepLink> = {
  payment_method: { label: m.add_a_payment_method(), to: "/settings/payments" },
  shipping_method: { label: m.add_a_shipping_method(), to: "/settings/shipping" },
  product: { label: m.add_a_product(), to: "/products" },
  tax: { label: m.set_up_tax(), to: "/settings/tax" },
  price_list: { label: m.create_a_price_list(), to: "/settings/prices" },
  domain: { label: m.add_a_store_domain(), to: "/settings/channels" },
  email: { label: m.configure_email(), to: "/settings/notifications" },
}

function stepFor(key: string): StepLink | undefined {
  return key in STEPS ? STEPS[key as SetupStepKey] : undefined
}

/** `/home` top card: first-run steps still missing for the channel; renders nothing when none are. */
export function SetupChecklistCard() {
  const { can } = usePermissions()
  const allowed = can("settings:read")
  const query = useQuery({
    ...rpc.admin.onboarding.checklist.queryOptions(),
    enabled: allowed,
  })
  const pending = query.data?.pending ?? []
  if (!allowed) return null
  if (query.error) {
    return (
      <Container className="flex flex-col gap-3">
        <Alert variant="error">{toApiError(query.error).message}</Alert>
      </Container>
    )
  }
  if (pending.length === 0) return null

  return (
    <Container className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <Heading level="h2">{m.finish_setting_up_your_store()}</Heading>
        <Text size="small" className="text-muted-foreground">
          {m.complete_these_steps_so_customers_can_buy_from()}
        </Text>
      </div>
      <ul className="flex flex-col gap-2">
        {pending.map((key) => {
          const step = stepFor(key)
          return (
            <li key={key}>
              {step ? (
                <Link to={step.to} className="text-sm font-medium hover:underline">
                  {step.label}
                </Link>
              ) : (
                <Text size="small">{key.replaceAll("_", " ")}</Text>
              )}
            </li>
          )
        })}
      </ul>
    </Container>
  )
}
