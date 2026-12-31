// Titles of the generated reference of the core and the database: "English | Turkish | English description | Turkish description".
// `docs-code.ts` asks for a line here when the code gets a new part.

export const CORE: Record<string, string> = {
  config:
    "Shop config | Mağaza yapılandırması | What `store.config.ts` holds and how it is checked. | `store.config.ts` içinde neler var ve nasıl denetlenir.",
  ctx: "Request context | İstek bağlamı | The database, clock, channel and caller that every function gets. | Her işlevin aldığı veritabanı, saat, kanal ve çağıran bilgisi.",
  errors: "Errors | Hatalar | The error classes and their codes. | Hata sınıfları ve kodları.",
  events:
    "Events | Olaylar | The events of a shop and what each one carries. | Mağazanın olayları ve her birinin taşıdığı veri.",
  http: "Security headers | Güvenlik başlıkları | The headers every answer of the API carries. | API'nin her yanıtına eklediği başlıklar.",
  jobs: "Jobs | İşler | Work that runs later or on a schedule. | Sonra veya zamanlanmış çalışan işler.",
  lib: "Helpers | Yardımcılar | Small functions that several features share. | Birkaç özelliğin ortak kullandığı küçük işlevler.",
  platform:
    "Platform | Platform | What Node.js and Cloudflare each provide to the core. | Node.js ve Cloudflare'in çekirdeğe sağladıkları.",
  agent:
    "Assistant | Asistan | Sessions, approvals and tool calls of the assistant. | Asistanın oturumları, onayları ve araç çağrıları.",
  agentMemory:
    "Assistant memory | Asistan belleği | What the assistant keeps between conversations. | Asistanın konuşmalar arasında sakladıkları.",
  agents:
    "Agents | Ajanlar | Agents of the shop and their runs. | Mağazanın ajanları ve çalışmaları.",
  apps: "Connected apps | Bağlı uygulamalar | Outside apps, their tokens and webhooks. | Dış uygulamalar, anahtarları ve webhook'ları.",
  audit: "Audit log | İşlem geçmişi | Who changed what and when. | Kim, neyi, ne zaman değiştirdi.",
  auth: "Sign-in and permissions | Giriş ve yetkiler | Staff, roles, API keys and access rules. | Ekip, roller, API anahtarları ve erişim kuralları.",
  backInStock:
    "Back in stock | Stok bildirimi | Requests to be told when a product returns. | Ürün gelince haber verme istekleri.",
  blog: "Blog | Blog | Posts, tags and comments. | Yazılar, etiketler ve yorumlar.",
  cache:
    "Cache | Önbellek | Cached reads, tags and purging. | Önbellekli okumalar, etiketler ve temizleme.",
  cart: "Cart | Sepet | Lines, prices and rules of a cart. | Sepetin satırları, fiyatları ve kuralları.",
  catalog:
    "Products | Ürünler | Products, variants and options. | Ürünler, varyantlar ve seçenekler.",
  catalogIndex:
    "Catalog index | Katalog dizini | The read model behind listings and search. | Listelerin ve aramanın arkasındaki okuma modeli.",
  channels:
    "Channels | Kanallar | Sales channels, domains and their settings. | Satış kanalları, alan adları ve ayarları.",
  checkout:
    "Checkout | Ödeme adımı | Reservations and the way from a cart to an order. | Rezervasyonlar ve sepetten siparişe giden yol.",
  collections:
    "Collections | Koleksiyonlar | Product groups, by hand or by rule. | Elle veya kuralla oluşan ürün grupları.",
  companies:
    "Companies | Şirketler | Company customers, members and terms. | Şirket müşterileri, üyeleri ve koşulları.",
  compat:
    "Compatibility | Uyumluluk | Checks that an app fits the installed version. | Uygulamanın kurulu sürüme uyduğunu denetler.",
  content:
    "Content types | İçerik türleri | Own content types and their entries. | Kendi içerik türleriniz ve kayıtları.",
  currencyChange:
    "Currency change | Para birimi değişikliği | Another default currency, with every amount converted. | Varsayılan para birimini, bütün tutarları çevirerek değiştirme.",
  customers:
    "Customers | Müşteriler | Accounts, addresses, groups, consent and deletion. | Hesaplar, adresler, gruplar, izinler ve silme.",
  digital:
    "Digital products | Dijital ürünler | Files of a product and download links. | Ürünün dosyaları ve indirme bağlantıları.",
  documents:
    "Documents | Belgeler | Invoices, slips and their templates. | Faturalar, fişler ve şablonları.",
  draftOrders:
    "Draft orders | Taslak siparişler | Orders that staff prepare for a customer. | Ekibin müşteri için hazırladığı siparişler.",
  automations:
    "Automations | Otomasyonlar | Marketing messages that follow something a customer did. | Müşterinin bir davranışını izleyen pazarlama mesajları.",
  emailCampaigns:
    "Message campaigns | Mesaj kampanyaları | Newsletters by e-mail, SMS or WhatsApp and their results. | E-posta, SMS veya WhatsApp ile giden bültenler ve sonuçları.",
  emailConfirm:
    "Newsletter confirmation | Bülten onayı | The link that confirms a subscription. | Aboneliği onaylayan bağlantı.",
  entitlements:
    "Limits | Sınırlar | Limits a host can set for a shop. | Barındıranın mağazaya koyabileceği sınırlar.",
  extend:
    "Extension points | Genişletme noktaları | Where a module joins the core. | Modülün çekirdeğe bağlandığı yerler.",
  facets:
    "Facets | Filtre özellikleri | Features to filter products by. | Ürünleri süzmeye yarayan özellikler.",
  fieldDefinitions:
    "Custom fields | Özel alanlar | Own fields on products, orders and customers. | Ürün, sipariş ve müşterilerde kendi alanlarınız.",
  fulfillment:
    "Shipments and returns | Gönderiler ve iadeler | Packing, shipping and taking goods back. | Paketleme, gönderme ve geri alma.",
  giftCards:
    "Gift cards | Hediye kartları | Codes, balances and their use. | Kodlar, bakiyeler ve kullanımları.",
  idempotency:
    "Idempotency | Yineleme koruması | Makes sure a repeated request acts once. | Yinelenen isteğin bir kez işlenmesini sağlar.",
  ids: "IDs | Kimlikler | Public ids and their prefixes. | Dışarıya verilen kimlikler ve önekleri.",
  launches:
    "Launches | Planlı yayınlar | Changes that go live together at a set time. | Belirlenen anda birlikte yayına giren değişiklikler.",
  marketing:
    "Marketing | Pazarlama | Campaign links and what they brought in. | Kampanya bağlantıları ve getirdikleri.",
  markets:
    "Markets | Pazarlar | Countries with their own currency and prices. | Kendi para birimi ve fiyatı olan ülkeler.",
  media:
    "Media | Medya | Uploads, pictures and private files. | Yüklemeler, görseller ve gizli dosyalar.",
  menus: "Menus | Menüler | Menus of the storefront. | Vitrinin menüleri.",
  messages:
    "Messages | Mesajlar | The parts, templates and look of marketing messages. | Pazarlama mesajlarının bölümleri, şablonları ve görünüşü.",
  notify:
    "Notifications | Bildirimler | Mails and texts, their templates and delivery. | E-posta ve SMS'ler, şablonları ve gönderimi.",
  observability:
    "Logs and health | Kayıtlar ve sağlık | Logs, error reports and health checks. | Günlükler, hata bildirimleri ve sağlık denetimi.",
  offers:
    "Sales tools | Satış araçları | What the shop shows to sell more, such as banners. | Mağazanın daha çok satmak için gösterdikleri, örneğin duyuru şeridi.",
  offerSignups:
    "Pop-up sign-ups | Açılır pencere kayıtları | The e-mail addresses left in pop-ups and their codes. | Açılır pencerelere bırakılan e-posta adresleri ve kodları.",
  onboarding:
    "First steps | İlk adımlar | The list of tasks of a new shop. | Yeni mağazanın yapılacaklar listesi.",
  orders:
    "Orders | Siparişler | Reading, changing and cancelling orders. | Siparişleri okuma, değiştirme ve iptal etme.",
  outbox:
    "Outbox | Giden kutusu | Events waiting to be delivered. | Teslim edilmeyi bekleyen olaylar.",
  pages:
    "Pages | Sayfalar | Pages, their sections and versions. | Sayfalar, bölümleri ve sürümleri.",
  payments:
    "Payments | Ödemeler | Payment methods, settlement and refunds. | Ödeme yöntemleri, tahsilat ve iadeler.",
  pricing:
    "Prices | Fiyatlar | Prices, price lists and exchange rates. | Fiyatlar, fiyat listeleri ve kurlar.",
  promotions:
    "Discounts | İndirimler | Conditions, actions and codes of a discount. | İndirimin koşulları, eylemleri ve kodları.",
  reports: "Reports | Raporlar | Sales figures and exports. | Satış rakamları ve dışa aktarma.",
  reviews:
    "Reviews | Değerlendirmeler | Product reviews and replies. | Ürün değerlendirmeleri ve yanıtlar.",
  savedViews:
    "Saved views | Kayıtlı görünümler | Filters a person keeps for a list. | Kişinin liste için sakladığı filtreler.",
  secrets:
    "Secrets | Gizli anahtarlar | Encrypted keys of providers. | Sağlayıcıların şifreli anahtarları.",
  seo: "Search engines | Arama motorları | Redirects, sitemaps and page data. | Yönlendirmeler, site haritaları ve sayfa verisi.",
  serviceKeys:
    "Service keys | Servis anahtarları | Keys of services that apps use. | Uygulamaların kullandığı servis anahtarları.",
  settings:
    "Settings | Ayarlar | Settings of a shop and of a channel. | Mağazanın ve kanalın ayarları.",
  shipping:
    "Shipping | Kargo | Zones, methods and price calculation. | Bölgeler, yöntemler ve ücret hesabı.",
  stock:
    "Stock | Stok | Levels, locations, holds and transfers. | Miktarlar, konumlar, ayırmalar ve aktarımlar.",
  storeApps:
    "Small apps | Küçük uygulamalar | Apps that run inside the shop, their code and rights. | Mağaza içinde çalışan uygulamalar, kodları ve hakları.",
  storeCredit: "Store credit | Mağaza kredisi | Balances of customers. | Müşterilerin bakiyeleri.",
  system:
    "System | Sistem | State of the database and the backups. | Veritabanının ve yedeklerin durumu.",
  tax: "Tax | Vergi | Zones, rates and splitting tax from prices. | Bölgeler, oranlar ve verginin fiyattan ayrılması.",
  themes: "Themes | Temalar | Look and texts of the storefront. | Vitrinin görünüşü ve metinleri.",
  telegram:
    "Telegram | Telegram | The shop's bot on Telegram, which writes new orders to the owner and the team. | Mağazanın Telegram botu, yeni siparişleri mağaza sahibine ve ekibine yazar.",
  whatsapp:
    "WhatsApp | WhatsApp | The shop's number at Meta, the approval of its messages and STOP answers. | Mağazanın Meta'daki numarası, mesajlarının onayı ve DUR yanıtları.",
  wishlist:
    "Wishlist | Favoriler | Products a customer keeps for later. | Müşterinin sonraya sakladığı ürünler.",
}

export const TABLES: Record<string, string> = {
  "admin-auth": "Staff sign-in | Ekip girişi",
  "admin-invites": "Staff invites | Ekip davetleri",
  agent: "Assistant | Asistan",
  agents: "Agents | Ajanlar",
  apps: "Connected apps | Bağlı uygulamalar",
  "auth-handoff": "Sign-in hand-over | Giriş devri",
  "back-in-stock": "Back in stock | Stok bildirimi",
  blog: "Blog | Blog",
  cart: "Cart and checkout | Sepet ve ödeme adımı",
  "catalog-collections": "Collections | Koleksiyonlar",
  "catalog-facets": "Facets | Filtre özellikleri",
  "catalog-options": "Options and variants | Seçenekler ve varyantlar",
  "catalog-products": "Products | Ürünler",
  channels: "Channels | Kanallar",
  "commerce-links": "Links between records | Kayıtlar arası bağlar",
  companies: "Companies | Şirketler",
  content: "Content types | İçerik türleri",
  "customer-auth": "Customer sign-in | Müşteri girişi",
  "customer-groups": "Customer groups | Müşteri grupları",
  customers: "Customers | Müşteriler",
  documents: "Documents | Belgeler",
  "document-templates": "Document templates | Belge şablonları",
  "draft-orders": "Draft orders | Taslak siparişler",
  automations: "Automations | Otomasyonlar",
  "message-templates": "Message templates | Mesaj şablonları",
  "email-automations": "Former e-mail automations | Eski e-posta otomasyonları",
  "email-campaigns": "Message campaigns | Mesaj kampanyaları",
  events: "Events and jobs | Olaylar ve işler",
  "field-definitions": "Custom fields | Özel alanlar",
  fulfillment: "Shipments and returns | Gönderiler ve iadeler",
  "gift-cards": "Gift cards | Hediye kartları",
  launches: "Launches | Planlı yayınlar",
  marketing: "Marketing | Pazarlama",
  markets: "Markets | Pazarlar",
  media: "Media | Medya",
  navigation: "Menus | Menüler",
  offers: "Sales tools | Satış araçları",
  notifications: "Notifications | Bildirimler",
  orderAgreements: "Order agreements | Sipariş sözleşmeleri",
  "order-lines": "Order lines | Sipariş satırları",
  orders: "Orders | Siparişler",
  pages: "Pages | Sayfalar",
  "password-reset": "Password reset | Parola sıfırlama",
  payments: "Payments | Ödemeler",
  phoneCodes: "Phone codes | Telefon kodları",
  pricing: "Prices | Fiyatlar",
  "product-related": "Related products | İlgili ürünler",
  promotions: "Discounts | İndirimler",
  "read-model": "Catalog index | Katalog dizini",
  redirects: "Redirects | Yönlendirmeler",
  reviews: "Reviews | Değerlendirmeler",
  roles: "Roles | Roller",
  "saved-views": "Saved views | Kayıtlı görünümler",
  security: "Security | Güvenlik",
  serviceKeys: "Service keys | Servis anahtarları",
  settings: "Settings | Ayarlar",
  "slug-history": "Old addresses | Eski adresler",
  stats: "Statistics | İstatistikler",
  stock: "Stock | Stok",
  "stock-orders": "Purchase orders and transfers | Satın alma ve aktarımlar",
  storeApps: "Small apps | Küçük uygulamalar",
  "store-credit": "Store credit | Mağaza kredisi",
  "tax-shipping": "Tax and shipping | Vergi ve kargo",
  themes: "Themes | Temalar",
  telegram: "Telegram | Telegram",
  whatsapp: "WhatsApp | WhatsApp",
  wishlist: "Wishlist | Favoriler",
}
