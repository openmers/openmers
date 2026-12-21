import type { AgentTemplate } from "./index"

export const OPERATIONS_TEMPLATES: readonly AgentTemplate[] = [
  {
    key: "stock_alerts",
    name: "Stock Alerts",
    category: "Operations",
    description: "Watches low stock levels and alerts the team with a clear restock summary.",
    triggerKind: "event",
    cron: null,
    event: "stock.low",
    instructions:
      "1. When the stock.low event arrives, read the low stock report with reports_lowStock.\n2. Inspect stock across locations with stock_levels_list and drill into shortages with stock_levels_get.\n3. Rank what will run out first and estimate reorder quantities.\n4. Draft the alert and check it with notifications_preview; use notifications_testSend only when the admin confirms.\n5. Sending a real alert is left to a human.\nFinish with a short report: what you checked, what you changed and whether it is live, what needs a human.",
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
      "1. Read revenue with reports_overview.\n2. Read best sellers with reports_topProducts and best buyers with reports_topCustomers.\n3. Compare cohorts with reports_newReturning and review tax with reports_taxSummary.\n4. Note week-over-week movement, anomalies and two or three recommendations.\n5. Publishing or sending the summary is left to a human.\nFinish with a short report: what you checked, what you changed and whether it is live, what needs a human.",
    allowedTools: [
      "reports_overview",
      "reports_topProducts",
      "reports_topCustomers",
      "reports_newReturning",
      "reports_taxSummary",
    ],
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
      "1. When the order.placed event arrives, review orders with orders_list and open the order with orders_get.\n2. Read its timeline with orders_steps and the customer record with customers_get.\n3. Check return policy and records with returns_list and returns_get.\n4. Draft a clear, polite reply about status, delivery and returns, then check any notification with notifications_preview.\n5. Sending a reply or notification is left to a human.\nFinish with a short report: what you checked, what you changed and whether it is live, what needs a human.",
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
]
