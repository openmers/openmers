import {
  Contact,
  FileText,
  Handshake,
  Landmark,
  Lock,
  type LucideIcon,
  ScrollText,
  Truck,
  Undo2,
} from "@openmers/ui/icons"
import type { rpc } from "../../lib/api"
import { m } from "../../paraglide/messages.js"

export type Policy = Awaited<ReturnType<typeof rpc.admin.pages.policies.list>>["items"][number]
export type PolicyRole = Policy["role"]
export type Template = Awaited<ReturnType<typeof rpc.admin.pages.legalTemplates>>[number]
export type PolicyVariable = Awaited<
  ReturnType<typeof rpc.admin.pages.policies.variables>
>["items"][number]

type Kind = {
  role: PolicyRole
  label: string
  hint: string
  icon: LucideIcon
  /** Its copy goes out with the order e-mail, so it may name the order and the customer. */
  perOrder?: true
}

/** The screen that holds what a filled-in value says. */
export const SOURCES = {
  store: { label: m.edit_store_details(), to: "/settings/store" },
  channel: { label: m.edit_store_name(), to: "/settings/channels" },
  returns: { label: m.edit_return_rules(), to: "/settings/returns" },
  shipping: { label: m.edit_delivery_countries(), to: "/settings/shipping" },
} as const

/** Every written policy in the order the list shows them. */
export const POLICIES: Kind[] = [
  {
    role: "returns",
    label: m.return_and_refund_policy(),
    hint: m.how_customers_send_goods_back_and_get_their(),
    icon: Undo2,
  },
  {
    role: "privacy",
    label: m.privacy_policy(),
    hint: m.what_you_do_with_personal_data_in_turkey(),
    icon: Lock,
  },
  {
    role: "terms",
    label: m.terms_of_service(),
    hint: m.the_rules_for_using_your_shop_customers_accept(),
    icon: ScrollText,
  },
  {
    role: "distance-sales",
    label: m.distance_sales_agreement(),
    hint: m.the_sales_contract_for_online_orders_in_turkey(),
    icon: Handshake,
    perOrder: true,
  },
  {
    role: "pre-information",
    label: m.pre_contract_information(),
    hint: m.what_a_customer_in_turkey_must_be_told(),
    icon: FileText,
    perOrder: true,
  },
  {
    role: "shipping",
    label: m.shipping_policy(),
    hint: m.delivery_times_costs_and_tracking(),
    icon: Truck,
  },
  {
    role: "contact",
    label: m.contact_information(),
    hint: m.how_customers_reach_you(),
    icon: Contact,
  },
  {
    role: "legal-notice",
    label: m.legal_notice(),
    hint: m.who_runs_the_shop_company_name_register_and(),
    icon: Landmark,
  },
]

/** Parts of a starting text nobody filled in yet, such as `[phone number]`; links are left alone. */
export function openBlanks(html: string): string[] {
  const text = new DOMParser().parseFromString(html, "text/html").body.textContent ?? ""
  return [...new Set(text.match(/\[[^[\]\n]{2,}\](?!\()/g) ?? [])]
}

/** The title a variable stands under beside the text. */
export function sectionOf({ name, group, source }: PolicyVariable): string {
  if (/^(buyer_|billing_|shipping_address)/.test(name)) return m.customer()
  if (group === "order") return m.order()
  return source === "returns" || source === "shipping" ? m.returns_and_delivery() : m.store()
}

/** Store details a text speaks of that nobody has filled in. */
export function unsetInStore(text: string, variables: readonly PolicyVariable[]) {
  return variables.filter(
    ({ name, source, value }) => source === "store" && !value && text.includes(`{{${name}}}`),
  )
}

/** What a customer would find empty; a line about an unset phone or tax number is left out instead. */
export function policyBlanks(text: string, unset: readonly PolicyVariable[]): string[] {
  const shown = unset.filter(({ name }) => name === "address" || name === "email")
  return [...shown.map(({ label }) => label), ...openBlanks(text)]
}
