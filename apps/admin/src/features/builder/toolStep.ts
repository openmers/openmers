import { lower } from "../../lib/text"
import { m } from "../../paraglide/messages.js"
import { getLocale } from "../../paraglide/runtime.js"

/** What people call the part of the shop a tool works on, by the first word of its name. */
const AREAS: Record<string, () => string> = {
  admins: m.admins,
  agent: m.area_assistant,
  agents: m.agents,
  apiKeys: m.api_keys,
  apps: m.apps,
  audit: m.area_audit,
  auth: m.area_account,
  automations: m.automations,
  backInStock: m.back_in_stock,
  blog: m.blog,
  campaigns: m.area_campaigns,
  carts: m.area_carts,
  channels: m.channels,
  checkout: m.checkout,
  collections: m.collections,
  companies: m.companies,
  contentEntries: m.area_content,
  contentTypes: m.content_types,
  customerEvents: m.customer_events,
  customers: m.customers,
  documents: m.documents,
  draftOrders: m.draft_orders_2,
  facets: m.facets,
  fieldDefinitions: m.area_fields,
  fulfillments: m.area_fulfillments,
  gift: m.area_gift,
  launches: m.launches,
  marketing: m.marketing,
  markets: m.markets,
  media: m.media,
  menus: m.menus,
  messageTemplates: m.tpl_title,
  notifications: m.notifications,
  offers: m.offers_title,
  onboarding: m.area_setup,
  orders: m.orders,
  outbox: m.outbox,
  pages: m.pages,
  payment: m.payments,
  payments: m.payments,
  postTags: m.tags,
  posts: m.area_posts,
  priceLists: m.price_lists_2,
  prices: m.prices,
  products: m.products,
  promotions: m.promotions,
  recordFields: m.area_fields,
  redirects: m.redirects,
  reports: m.reports,
  returns: m.returns,
  reviews: m.reviews,
  roles: m.roles,
  serviceKeys: m.area_keys,
  shipping: m.shipping,
  stock: m.stock,
  stockOrders: m.area_stockorders,
  store: m.area_store,
  storeApps: m.apps,
  suppliers: m.suppliers,
  system: m.system,
  tax: m.tax,
  themes: m.area_themes,
  web: m.area_web,
  wishlist: m.area_wishlist,
}

const NAMES: Record<string, string> = { telegram: "Telegram", whatsapp: "WhatsApp" }

/** Tools of the chat itself, which touch no part of the shop. */
const OWN: Record<string, { now: () => string; done: () => string }> = {
  tools_open: { now: m.step_tools_now, done: m.step_tools_done },
  admin_open: { now: m.step_screen_now, done: m.step_screen_done },
  tasks_set: { now: m.step_tasks_now, done: m.step_tasks_done },
}

/** Read top down: the first that fits the rest of the name says what the tool does. */
const KINDS = [
  [
    "read",
    /^(reports|audit|web)_|(^|_)(list\w*|\w+List|get|search\w*|\w*preview\w*|\w*status|overview|templates|checklist|history|breakdown|variables|handlers|kinds|audience|look|review|rehearse|usage|runs|goals|state|steps|catalog|permissions|folders|visits|versions|own|contact|codes|noPrice|check|export\w*|labels|\w*Label|batch|demand|events|missingTranslations|agreement|recoverable|\w+Preview|methodMismatches|paymentMethods|pendingTransfers|legalTemplates|forCustomer|filter_pages)$/,
  ],
  ["send", /_(send|testSend|sendTest|remind|resendMessage|queue|submit)$/],
  ["delete", /_(delete\w*|remove\w*|revoke|void|clear\w*|uninstall|anonymize|smartDelete)$/],
  [
    "create",
    /_(create\w*|add\w*|duplicate|import\w*|fromOrder|fromStore|digital_attach|smartCreate|installPrivate)$/,
  ],
] as const

const TEXTS = {
  read: { now: m.step_read_now, done: m.step_read_done },
  send: { now: m.step_send_now, done: m.step_send_done },
  delete: { now: m.step_delete_now, done: m.step_delete_done },
  create: { now: m.step_create_now, done: m.step_create_done },
  update: { now: m.step_update_now, done: m.step_update_done },
}

/** A tool call in the words of the panel, "Read products"; a tool nobody named here keeps its own name. */
export function toolStep(name: string, done: boolean): string {
  const own = Object.hasOwn(OWN, name) ? OWN[name] : undefined
  if (own) return done ? own.done() : own.now()
  const word = name.split("_", 1)[0] ?? ""
  const area = NAMES[word] ?? AREAS[word]?.()
  if (!area) return name
  const kind = KINDS.find(([, pattern]) => pattern.test(name))?.[0] ?? "update"
  // Turkish starts the sentence with the area, English has it inside
  const inside = getLocale() === "en" && !(word in NAMES) ? lower(area) : area
  return TEXTS[kind][done ? "done" : "now"]({ area: inside })
}
