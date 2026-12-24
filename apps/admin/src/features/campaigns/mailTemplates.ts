/** Starting points for a marketing e-mail, in the shop's language; everything is meant to be edited. */
export type MailTemplate = {
  id: string
  label: string
  description: string
  subject: string
  body: string
}

type Texts = Record<"en" | "tr", { subject: string; body: string }>

const link = (text: string) => `<p><a href="/">${text}</a></p>`

const TEMPLATES: { id: string; label: string; description: string; texts?: Texts }[] = [
  { id: "blank", label: "Blank", description: "Start with an empty e-mail." },
  {
    id: "new_product",
    label: "New product",
    description: "Introduce one product: a picture, why it is good, a link to it.",
    texts: {
      en: {
        subject: "Meet our newest arrival",
        body: `<h2>Just landed</h2><p>We have something new for you. Here is what makes it special:</p><ul><li>First reason to love it</li><li>Second reason to love it</li></ul>${link("See it in the shop")}`,
      },
      tr: {
        subject: "Yeni ürünümüzle tanış",
        body: `<h2>Yeni geldi</h2><p>Senin için yeni bir ürünümüz var. Onu özel yapan şeyler:</p><ul><li>Sevmen için ilk neden</li><li>Sevmen için ikinci neden</li></ul>${link("Mağazada gör")}`,
      },
    },
  },
  {
    id: "new_collection",
    label: "New collection",
    description: "Show what is new this season and link to the collection.",
    texts: {
      en: {
        subject: "Our new collection is here",
        body: `<h2>The new collection is here</h2><p>Fresh pieces, chosen with care. Have a look before your favourite is gone.</p>${link("Browse the collection")}`,
      },
      tr: {
        subject: "Yeni koleksiyonumuz geldi",
        body: `<h2>Yeni koleksiyon burada</h2><p>Özenle seçilmiş yepyeni parçalar. Beğendiğin tükenmeden göz at.</p>${link("Koleksiyona göz at")}`,
      },
    },
  },
  {
    id: "sale",
    label: "Sale",
    description: "Announce a discount. Set it up under Promotions first, then name it here.",
    texts: {
      en: {
        subject: "Our sale has started",
        body: `<h2>The sale is on</h2><p>For a short time, selected products cost less. Write here how much, on what and until when.</p>${link("Shop the sale")}`,
      },
      tr: {
        subject: "İndirim başladı",
        body: `<h2>İndirim başladı</h2><p>Seçili ürünler kısa bir süre için daha uygun. Ne kadar, hangi ürünlerde ve ne zamana kadar olduğunu buraya yaz.</p>${link("İndirimli ürünlere git")}`,
      },
    },
  },
  {
    id: "favourites",
    label: "Customer favourites",
    description: "Point to the products others buy most.",
    texts: {
      en: {
        subject: "What our customers love most",
        body: `<h2>Customer favourites</h2><p>Not sure where to start? These are the products our customers come back for.</p><ul><li>First favourite</li><li>Second favourite</li><li>Third favourite</li></ul>${link("See them all")}`,
      },
      tr: {
        subject: "Müşterilerimizin en sevdikleri",
        body: `<h2>En çok sevilenler</h2><p>Nereden başlayacağını bilemiyor musun? Müşterilerimizin tekrar tekrar aldığı ürünler bunlar.</p><ul><li>Birinci favori</li><li>İkinci favori</li><li>Üçüncü favori</li></ul>${link("Hepsini gör")}`,
      },
    },
  },
  {
    id: "come_back",
    label: "Come back",
    description: "Write to customers who have not ordered for a while.",
    texts: {
      en: {
        subject: "We have missed you",
        body: `<h2>It has been a while</h2><p>A lot has changed since your last visit. Come and see what is new.</p>${link("Visit the shop")}`,
      },
      tr: {
        subject: "Seni özledik",
        body: `<h2>Uzun zaman oldu</h2><p>Son ziyaretinden beri çok şey değişti. Gel, yeniliklere bak.</p>${link("Mağazaya git")}`,
      },
    },
  },
]

/** Turkish for a Turkish shop, English for any other language. */
export function mailTemplates(lang: string | undefined): MailTemplate[] {
  const key = lang?.toLowerCase().startsWith("tr") ? "tr" : "en"
  return TEMPLATES.map(({ texts, ...template }) => ({
    ...template,
    subject: texts?.[key].subject ?? "",
    body: texts?.[key].body ?? "",
  }))
}
