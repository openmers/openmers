const en = {
  title: "Share cart",
  intro: "Links work for 90 days after they were last shared.",
  links: "Links",
  opened: "Opened",
  taken: "Added to a cart",
  button: "Button",
  text: "Text",
  textHint: "Leave it empty for the text in the visitor's own language.",
  style: "Style",
  filled: "Filled",
  outline: "Outline",
  plain: "Text only",
  own: "Color of its own",
  ownHint: "Without it the button has the colors of the shop.",
  color: "Color",
  preview: "Preview",
  save: "Save",
  saved: "Saved",
  newest: "Newest links",
  none: "No links yet",
  noneHint:
    "The button is on the cart page of your shop. Links appear here once someone shares a cart.",
  made: "Made",
  content: "Content",
  items: (items: number, pieces: number) => `Products: ${items}, pieces: ${pieces}`,
}

const tr: typeof en = {
  title: "Sepet paylaşımı",
  intro: "Bağlantılar son paylaşımdan sonra 90 gün çalışır.",
  links: "Bağlantı",
  opened: "Görüntülenme",
  taken: "Sepete aktarma",
  button: "Düğme",
  text: "Metin",
  textHint: "Boş bırakırsanız ziyaretçi metni kendi dilinde görür.",
  style: "Görünüm",
  filled: "Dolu",
  outline: "Çerçeveli",
  plain: "Yalnız metin",
  own: "Özel renk",
  ownHint: "Kapalıyken düğme mağazanın renklerini kullanır.",
  color: "Renk",
  preview: "Önizleme",
  save: "Kaydet",
  saved: "Kaydedildi",
  newest: "Son bağlantılar",
  none: "Henüz bağlantı yok",
  noneHint:
    "Düğme mağazanızın sepet sayfasında durur. Biri sepetini paylaşınca bağlantı burada görünür.",
  made: "Oluşturulma",
  content: "İçerik",
  items: (items: number, pieces: number) => `${items} ürün, ${pieces} adet`,
}

/** What the staff reads. */
export const adminWordsOf = (lang: string) => (lang.startsWith("tr") ? tr : en)

export type AdminWords = ReturnType<typeof adminWordsOf>
