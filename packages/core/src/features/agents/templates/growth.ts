import type { AgentTemplate } from "./index"

export const GROWTH_TEMPLATES: readonly AgentTemplate[] = [
  {
    key: "abandoned_cart_recovery",
    name: "Abandoned Cart Recovery",
    category: "Growth",
    description:
      "Reviews abandoned carts and tunes the cart reminder flow, reporting recovered carts in chat.",
    triggerKind: "event",
    cron: null,
    event: "cart.reminder",
    instructions:
      "1. When the cart.reminder event arrives, review abandoned carts with carts_abandonedList.\n2. Read current reminder settings with carts_reminder_get.\n3. Tune the delay or enabled state with carts_reminder_update only when the data supports it.\n4. Keep reminder copy short and free of discounts unless the admin asks; sending is left to a human.\nFinish with a short report: what you checked, what you changed and whether it is live, what needs a human.",
    allowedTools: ["carts_abandonedList", "carts_reminder_get", "carts_reminder_update"],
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
      "1. Read performance with reports_overview and reports_topProducts.\n2. Review key pages with pages_list, candidates with products_list and theme setup with themes_state.\n3. Pick one change to test and write a hypothesis, variant, success metric and sample size.\n4. Keep the plan read-only in chat; changing live pages or settings is left to a human.\nFinish with a short report: what you checked, what you changed and whether it is live, what needs a human.",
    allowedTools: [
      "reports_overview",
      "reports_topProducts",
      "pages_list",
      "products_list",
      "themes_state",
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
      "1. Review lapsed buyers with customers_list and current smart segments with customers_groups_smartList.\n2. Create or refresh a winback segment with customers_groups_smartCreate when useful.\n3. Draft a paused promotion with promotions_create.\n4. Check the message with notifications_preview.\n5. Activating the promotion or sending the message is left to a human.\nFinish with a short report: what you checked, what you changed and whether it is live, what needs a human.",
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
      "1. Read current content with products_list, pages_list and posts_list.\n2. Open items with products_get, pages_get and posts_get.\n3. Draft stronger titles, descriptions, body copy and meta fields, keeping tone and languages consistent.\n4. Save the copy of draft items with products_update, pages_update, posts_create and posts_update; for items already active or published, write the suggested copy in chat, because an update there is live at once. Save complete text only, and add needed tags with postTags_create after checking postTags_list.\n5. Publishing is left to a human.\nFinish with a short report: what you checked, what you changed and whether it is live, what needs a human.",
    allowedTools: [
      "products_list",
      "products_get",
      "products_update",
      "pages_list",
      "pages_get",
      "pages_update",
      "posts_list",
      "posts_get",
      "posts_create",
      "posts_update",
      "postTags_list",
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
      "1. Read best sellers with reports_topProducts and products_list.\n2. Review price lists with priceLists_list and current campaigns with promotions_list.\n3. Draft or adjust paused promotions with promotions_create and promotions_update.\n4. Propose price changes with reasons, then submit them with prices_set; the prices have no draft state and are saved only after a human approves the card.\n5. Activating campaigns is left to a human.\nFinish with a short report: what you checked, what you changed and whether it is live, what needs a human.",
    allowedTools: [
      "prices_set",
      "priceLists_list",
      "promotions_create",
      "promotions_list",
      "promotions_update",
      "reports_topProducts",
      "products_list",
    ],
  },
]
