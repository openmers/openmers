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
  store: { label: "Edit store details", to: "/settings/store" },
  channel: { label: "Edit store name", to: "/settings/channels" },
  returns: { label: "Edit return rules", to: "/settings/returns" },
  shipping: { label: "Edit delivery countries", to: "/settings/shipping" },
} as const

/** Every written policy in the order the list shows them. */
export const POLICIES: Kind[] = [
  {
    role: "returns",
    label: "Return and refund policy",
    hint: "How customers send goods back and get their money.",
    icon: Undo2,
  },
  {
    role: "privacy",
    label: "Privacy policy",
    hint: "What you do with personal data. In Turkey this is also the KVKK notice.",
    icon: Lock,
  },
  {
    role: "terms",
    label: "Terms of service",
    hint: "The rules for using your shop. Customers accept them at the checkout.",
    icon: ScrollText,
  },
  {
    role: "distance-sales",
    label: "Distance sales agreement",
    hint: "The sales contract for online orders in Turkey. Customers accept it at the checkout and get it with the order e-mail, filled with their order.",
    icon: Handshake,
    perOrder: true,
  },
  {
    role: "pre-information",
    label: "Pre-contract information",
    hint: "What a customer in Turkey must be told before ordering. It is accepted at the checkout and sent with the order e-mail.",
    icon: FileText,
    perOrder: true,
  },
  {
    role: "shipping",
    label: "Shipping policy",
    hint: "Delivery times, costs and tracking.",
    icon: Truck,
  },
  {
    role: "contact",
    label: "Contact information",
    hint: "How customers reach you.",
    icon: Contact,
  },
  {
    role: "legal-notice",
    label: "Legal notice",
    hint: "Who runs the shop: company name, register and tax numbers.",
    icon: Landmark,
  },
]

/** Parts of a starting text nobody filled in yet, such as `[phone number]`; links are left alone. */
export function openBlanks(html: string): string[] {
  const text = new DOMParser().parseFromString(html, "text/html").body.textContent ?? ""
  return [...new Set(text.match(/\[[^[\]\n]{2,}\](?!\()/g) ?? [])]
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
