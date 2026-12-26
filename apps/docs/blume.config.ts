import { defineConfig } from "blume"
import { openapi } from "blume/reference"

type Entry = [en: string, tr: string, path: string, icon: string]
/** A menu at the top; its entries lead to the start of a group in the sidebar. */
const tab = (en: string, tr: string, path: string, entries: Entry[] = []) => ({
  label: { en, tr },
  path,
  ...(entries.length > 0 && {
    items: entries.map(([en, tr, path, icon]) => ({ label: { en, tr }, path, icon })),
  }),
})

export default defineConfig({
  title: "Openmers Docs",
  description: "How to install, run and extend Openmers, the open-source commerce platform.",
  logo: { image: "/logo.svg", text: "Openmers", href: "/" },
  content: { root: "docs" },
  github: { owner: "openmers", repo: "openmers", branch: "main", dir: "apps/docs" },
  i18n: {
    defaultLocale: "en",
    locales: [
      { code: "en", label: "English" },
      { code: "tr", label: "Türkçe" },
    ],
  },
  // Written by `pnpm docs:reference` from the API's own schemas.
  reference: [openapi({ route: "/reference/catalog", spec: "./openapi.json" })],
  navigation: {
    sidebar: { display: "group" },
    tabs: [
      tab("Start", "Başlangıç", "/start"),
      tab("Features", "Özellikler", "/features", [
        ["Everything at a glance", "Hepsi bir bakışta", "/features", "sparkles"],
        ["Selling to companies", "Şirketlere satış", "/features/contract-prices", "building-2"],
        ["Buying", "Satın alma", "/features/guest-and-account", "shopping-cart"],
        ["Search", "Arama", "/features/search-and-filters", "search"],
        ["Selling abroad", "Yurt dışına satış", "/features/sell-abroad", "globe"],
        ["Approvals and audit", "Onaylar ve işlem geçmişi", "/features/approvals", "list-checks"],
        ["Privacy and security", "Gizlilik ve güvenlik", "/features/security", "shield-check"],
      ]),
      tab("Store", "Mağaza", "/store", [
        ["Products and stock", "Ürünler ve stok", "/store/products", "package"],
        ["Prices and discounts", "Fiyatlar ve indirimler", "/store/prices", "tag"],
        ["Orders", "Siparişler", "/store/orders", "shopping-cart"],
        ["Customers", "Müşteriler", "/store/customers", "users"],
        ["Content and marketing", "İçerik ve pazarlama", "/store/content", "megaphone"],
      ]),
      tab("Settings", "Ayarlar", "/settings", [
        ["Where you sell", "Nerede satıyorsunuz", "/settings/channels", "globe"],
        ["Payment and shipping", "Ödeme ve kargo", "/settings/payments", "credit-card"],
        ["Look and messages", "Görünüm ve iletiler", "/settings/theme", "palette"],
        ["People and keys", "Kişiler ve anahtarlar", "/settings/access", "key-round"],
      ]),
      tab("Assistant", "Asistan", "/agent"),
      tab("Hosting", "Barındırma", "/hosting"),
      tab("Build", "Geliştirme", "/develop", [
        ["First steps", "İlk adımlar", "/develop", "rocket"],
        ["Apps", "Uygulamalar", "/develop/apps", "blocks"],
        ["Sign-in and permissions", "Oturum ve yetkiler", "/develop/auth-overview", "key-round"],
        ["Commerce", "Ticaret", "/develop/commerce-catalog", "shopping-cart"],
        ["Your own storefront", "Kendi vitrininiz", "/develop/own-storefront", "store"],
        ["Pages in the admin", "Panele sayfa", "/develop/admin-pages", "layout-dashboard"],
        ["Modules and webhooks", "Modüller ve webhook'lar", "/develop/modules", "plug"],
        ["The core", "Çekirdek", "/develop/core-feature", "box"],
      ]),
      tab("Reference", "Başvuru", "/reference", [
        ["Shop API", "Shop API", "/reference/shop-cart", "shopping-cart"],
        ["Admin API", "Admin API", "/reference/admin-orders", "server"],
        ["Admin components", "Panel bileşenleri", "/reference/ui", "layout-dashboard"],
        ["Storefront components", "Vitrin bileşenleri", "/reference/shop-ui", "store"],
        ["Core functions", "Çekirdek işlevleri", "/reference/core-code", "box"],
        ["Database", "Veritabanı", "/reference/database", "database"],
        ["Agent tools", "Ajan araçları", "/reference/agent-tools", "bot"],
        ["Commands", "Komutlar", "/reference/commands", "terminal"],
      ]),
    ],
  },
  // Code stands on a dark block in both color modes.
  markdown: { code: { theme: { light: "github-dark", dark: "github-dark" } } },
  // The answers would go nowhere: the site has no analytics.
  feedback: false,
  // Colors, radii and shadows are the panel's own: see theme.css.
  theme: { mode: "light", fonts: { mono: "jetbrains-mono" } },
  footer: {
    links: [{ label: "GitHub", href: "https://github.com/openmers/openmers" }],
  },
  deployment: { site: "https://docs.openmers.com" },
})
