import type { AgentCategory, AgentTriggerKind } from "./types"
export type AgentTemplate = {
  key: string
  name: string
  category: AgentCategory
  description: string
  triggerKind: AgentTriggerKind
  cron: string | null
  event: string | null
  instructions: string
  allowedTools: string[]
}
/** Built-in agent catalog (code-side; adding a template creates an `agents` row with its key). */
export const AGENT_TEMPLATES: readonly AgentTemplate[] = [
  {
    key: "store_builder",
    name: "Store Builder",
    category: "Storefront",
    description:
      "Sets up store settings, theme drafts, pages, menus, collections and first products as drafts for review.",
    triggerKind: "manual",
    cron: null,
    event: null,
    instructions:
      "Help the admin set up the storefront. Read current store settings, theme state, pages, menus, collections and products first. Create or update pages, menus, collections and products as drafts only, save theme settings as a draft, and never publish. Summarize every change and leave publishing to a human.",
    allowedTools: [
      "store_settings_get",
      "store_settings_update",
      "themes_state",
      "themes_saveDraftSettings",
      "themes_publishSettings",
      "pages_create",
      "pages_update",
      "menus_set",
      "collections_create",
      "products_create",
    ],
  },
  {
    key: "product_photographer",
    name: "Product Photographer",
    category: "Content",
    description:
      "Writes product image briefs, updates alt text and organizes media for product photography.",
    triggerKind: "manual",
    cron: null,
    event: null,
    instructions:
      "Help prepare product imagery. Inspect the product and its existing media, list missing shots, write concise image briefs and update product text such as alt text and captions as drafts. Use the media tools to organize uploads. Do not publish changes.",
    allowedTools: [
      "products_get",
      "products_update",
      "media_list",
      "media_create",
      "media_confirm",
    ],
  },
  {
    key: "abandoned_cart_recovery",
    name: "Abandoned Cart Recovery",
    category: "Growth",
    description:
      "Reviews abandoned carts and tunes the cart reminder flow, reporting recovered carts in chat.",
    triggerKind: "event",
    cron: null,
    event: "cart.abandoned",
    instructions:
      "When an abandoned cart event arrives, review the cart, the reminder settings and recent abandoned carts. Adjust reminder settings when useful and summarize what you found and what you changed. Keep messages helpful, short and free of discounts unless the admin asks.",
    allowedTools: ["carts_abandonedList", "carts_reminder_get", "carts_reminder_update"],
  },
  {
    key: "seo_geo_audit",
    name: "SEO & GEO Audit",
    category: "Growth",
    description:
      "Audits products, pages, posts and redirects for search and generative-search visibility, then drafts fixes.",
    triggerKind: "schedule",
    cron: "0 6 * * 1",
    event: null,
    instructions:
      "Run a search and generative-search visibility audit. Inspect products, pages, posts, redirects and report metrics. Look for missing titles, thin descriptions, broken internal links, duplicate content and redirect gaps. Report findings and suggested draft copy in chat; do not publish without approval.",
    allowedTools: [
      "products_list",
      "products_get",
      "pages_list",
      "pages_get",
      "posts_list",
      "posts_get",
      "redirects_list",
      "reports_overview",
      "reports_lowStock",
      "reports_topProducts",
      "reports_topCustomers",
      "reports_newReturning",
      "reports_taxSummary",
      "reports_export",
      "reports_paymentMethods",
      "reports_rebuild",
    ],
  },
  {
    key: "ab_test_planner",
    name: "A/B Test Planner",
    category: "Growth",
    description:
      "Reads store, page, product and theme data to propose a read-only A/B test plan in chat.",
    triggerKind: "manual",
    cron: null,
    event: null,
    instructions:
      "Study current store performance, top products, key pages and theme settings. Propose a concrete A/B test plan with a hypothesis, variant, success metric and sample size. This template is planning only: do not change live pages or settings.",
    allowedTools: [
      "reports_overview",
      "reports_topProducts",
      "pages_list",
      "products_list",
      "themes_state",
    ],
  },
  {
    key: "stock_alerts",
    name: "Stock Alerts",
    category: "Operations",
    description: "Watches low stock levels and alerts the team with a clear restock summary.",
    triggerKind: "event",
    cron: null,
    event: "low_stock",
    instructions:
      "When a low stock event arrives, inspect low stock report and stock levels across locations. Identify what will run out first and how much to reorder. Prepare a concise restock alert and preview the notification; send a test only when the admin confirms.",
    allowedTools: [
      "reports_lowStock",
      "stock_levels_list",
      "stock_levels_get",
      "notifications_preview",
      "notifications_testSend",
    ],
  },
  {
    key: "weekly_sales_summary",
    name: "Weekly Sales Summary",
    category: "Reports",
    description:
      "Posts a weekly sales summary covering revenue, top products, customers, new vs returning buyers and tax.",
    triggerKind: "schedule",
    cron: "0 8 * * 1",
    event: null,
    instructions:
      "Prepare the weekly sales summary from report data. Cover revenue overview, top products, top customers, new versus returning customers and tax summary. Highlight week-over-week movement, anomalies and two or three actionable recommendations. Keep the summary concise in chat.",
    allowedTools: [
      "reports_overview",
      "reports_topProducts",
      "reports_topCustomers",
      "reports_newReturning",
      "reports_taxSummary",
    ],
  },
  {
    key: "competitor_tracking",
    name: "Competitor Tracking",
    category: "Research",
    description: "Compares store pages, posts and products against notes the admin pastes in chat.",
    triggerKind: "manual",
    cron: null,
    event: null,
    instructions:
      "Use the notes or text the admin pastes about competitors. Compare it with the store's pages, posts and products, highlight positioning gaps and content opportunities, and summarize the comparison. There is no external browsing tool; rely only on material provided in chat and store data.",
    allowedTools: ["pages_list", "pages_get", "posts_list", "posts_get", "products_list"],
  },
  {
    key: "order_support_replies",
    name: "Order Support Replies",
    category: "Support",
    description: "Prepares customer support replies by reading order, return and customer details.",
    triggerKind: "event",
    cron: null,
    event: "order.placed",
    instructions:
      "Review the order and related return and customer records when an order event arrives. Draft a clear, polite support reply addressing likely questions about status, delivery and returns. Preview any notification before suggesting it; sending needs explicit approval.",
    allowedTools: [
      "orders_list",
      "orders_get",
      "orders_steps",
      "returns_list",
      "returns_get",
      "customers_get",
      "notifications_preview",
    ],
  },
  {
    key: "customer_winback",
    name: "Customer Winback",
    category: "Growth",
    description:
      "Finds lapsed customer segments and proposes a winback group and paused promotion.",
    triggerKind: "schedule",
    cron: "0 9 * * 1",
    event: null,
    instructions:
      "Find customers who have not purchased recently. Review existing smart segments and create or update a winback customer group when useful. Propose a winback promotion in paused state and preview the message. Summarize the segment size and offer for admin approval.",
    allowedTools: [
      "customers_groups_smartCreate",
      "customers_groups_smartList",
      "customers_list",
      "promotions_create",
      "notifications_preview",
    ],
  },
  {
    key: "content_meta_writer",
    name: "Content & Meta Writer",
    category: "Content",
    description:
      "Drafts product, page and post copy, titles, meta descriptions and tags in multiple languages.",
    triggerKind: "manual",
    cron: null,
    event: null,
    instructions:
      "Draft or improve product, page and post content and meta fields. Match the store's tone, keep translations consistent across supported languages, and create tags when needed. Save changes as drafts and summarize what changed; never publish.",
    allowedTools: [
      "products_update",
      "pages_update",
      "posts_create",
      "posts_update",
      "postTags_create",
    ],
  },
  {
    key: "pricing_campaign_planner",
    name: "Pricing & Campaign Planner",
    category: "Growth",
    description:
      "Analyzes top products and price lists to propose a paused pricing and campaign plan.",
    triggerKind: "manual",
    cron: null,
    event: null,
    instructions:
      "Review top products, price lists and current promotions. Propose pricing changes and a campaign plan with clear reasoning. Create or update promotions in paused state only and show a summary for approval; do not activate campaigns or change live prices without explicit confirmation.",
    allowedTools: [
      "prices_set",
      "priceLists_list",
      "promotions_create",
      "promotions_update",
      "reports_topProducts",
    ],
  },
]

export function findAgentTemplate(key: string): AgentTemplate | undefined {
  return AGENT_TEMPLATES.find((template) => template.key === key)
}
