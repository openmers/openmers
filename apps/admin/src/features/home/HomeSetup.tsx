import { Alert, buttonVariants, SetupGuide } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"

type SetupStepKey = Awaited<
  ReturnType<typeof rpc.admin.onboarding.checklist>
>["steps"][number]["key"]

type StepRoute =
  | "/settings/payments"
  | "/settings/shipping"
  | "/products"
  | "/settings/tax"
  | "/settings/prices"
  | "/settings/channels"
  | "/settings/notifications"

type StepLink = { label: string; about: string; to: StepRoute }

const STEPS: Record<SetupStepKey, StepLink> = {
  payment_method: {
    label: m.add_a_payment_method(),
    about: m.setup_payment_method_about(),
    to: "/settings/payments",
  },
  shipping_method: {
    label: m.add_a_shipping_method(),
    about: m.setup_shipping_method_about(),
    to: "/settings/shipping",
  },
  product: { label: m.add_a_product(), about: m.setup_product_about(), to: "/products" },
  tax: { label: m.set_up_tax(), about: m.setup_tax_about(), to: "/settings/tax" },
  price_list: {
    label: m.create_a_price_list(),
    about: m.setup_price_list_about(),
    to: "/settings/prices",
  },
  domain: {
    label: m.add_a_store_domain(),
    about: m.setup_domain_about(),
    to: "/settings/channels",
  },
  email: {
    label: m.configure_email(),
    about: m.setup_email_about(),
    to: "/settings/notifications",
  },
}

/** First-run steps of the channel, each leading to the screen that does it; gone once all are done. */
export function HomeSetup() {
  const query = useQuery(rpc.admin.onboarding.checklist.queryOptions())
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data || query.data.pending.length === 0) return null
  return (
    <SetupGuide
      title={m.finish_setting_up_your_store()}
      description={m.complete_these_steps_so_customers_can_buy_from()}
      steps={query.data.steps.map(({ key, done }) => {
        const { label, about, to } = STEPS[key]
        return {
          id: key,
          title: label,
          description: about,
          done,
          action: (
            <Link to={to} className={buttonVariants({ variant: done ? "secondary" : "primary" })}>
              {done ? m.open() : label}
            </Link>
          ),
        }
      })}
    />
  )
}
