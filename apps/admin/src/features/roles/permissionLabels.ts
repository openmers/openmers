import { m } from "../../paraglide/messages.js"

const GROUPS: Record<string, string> = {
  admins: m.staff_accounts(),
  agent: m.ai_agent(),
  apiKeys: m.api_keys(),
  approvals: m.permission_approvals(),
  apps: m.apps(),
  audit: m.audit_log(),
  channels: m.channels(),
  companies: m.companies(),
  customers: m.customers(),
  media: m.media_library(),
  orders: m.orders(),
  outbox: m.background_jobs(),
  pages: m.pages_and_blog(),
  prices: m.prices(),
  products: m.products(),
  promotions: m.promotions(),
  quotes: m.permission_quotes(),
  reports: m.reports(),
  reviews: m.reviews(),
  roles: m.roles(),
  secrets: m.service_keys_and_passwords(),
  settings: m.store_settings(),
  stock: m.stock(),
  themes: m.theme(),
}

const ACTIONS: Record<string, string> = {
  read: m.view(),
  write: m.edit(),
  approve: m.approve(),
  decide: m.action_decide(),
  delete: m.delete(),
  export: m.export(),
  moderate: m.action_moderate(),
  offer: m.action_offer(),
  setup: m.set_up(),
  read_pii: m.see_full_e_mail_and_phone(),
  "agent:use": m.chat_with_the_agent(),
  "agent:publish": m.publish_agent_drafts(),
}

const words = (text: string) => {
  const spaced = text
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replaceAll("_", " ")
    .toLowerCase()
  return spaced.charAt(0).toUpperCase() + spaced.slice(1)
}

/** `orders` -> `Orders`; app permissions without an entry here fall back to their own code. */
export const groupLabel = (prefix: string) => GROUPS[prefix] ?? words(prefix)

/** `orders:read` -> `View`. */
export function permissionLabel(permission: string): string {
  const action = permission.slice(permission.indexOf(":") + 1)
  return ACTIONS[permission] ?? ACTIONS[action] ?? words(action)
}
