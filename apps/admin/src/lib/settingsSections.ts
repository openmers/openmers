import { m } from "../paraglide/messages.js"

export const MORE_SETTINGS_SECTION = m.more()

/** Label-based settings sections; unmatched entries fall into More. */
export const settingsSections: { title: string; labels: readonly string[] }[] = [
  {
    title: m.store(),
    labels: [
      m.store_details(),
      m.theme(),
      m.channels(),
      m.markets(),
      m.languages(),
      m.translations(),
      m.tax(),
      m.shipping(),
      m.payments(),
      m.returns(),
      m.policies(),
      m.checkout(),
      m.customer_events(),
    ],
  },
  {
    title: m.catalog(),
    labels: [m.stock(), m.price_lists_2(), m.facets(), m.custom_fields(), m.menus(), m.redirects()],
  },
  {
    title: m.customers(),
    labels: [m.favourites(), m.back_in_stock(), m.abandoned_cart_reminder(), m.notifications()],
  },
  {
    title: m.section_ai(),
    labels: [m.memory(), m.ai_usage(), m.agent_drafts(), m.agent_templates(), m.templates()],
  },
  {
    title: m.access(),
    labels: [m.roles(), m.admins(), m.api_keys(), m.apps()],
  },
  { title: m.system(), labels: [m.audit_log(), m.outbox(), m.system()] },
]
