const en = {
  share: "Share cart",
  message: "Have a look at my cart:",
  whatsapp: "WhatsApp",
  device: "Share",
  copy: "Copy link",
  copied: "The link was copied.",
  personalized: "Personalized items are not part of the link.",
  gone: "This link no longer works",
  goneHint: "Ask the person who sent it for a new one.",
  toShop: "Go to the shop",
  pieces: "Quantity:",
  out: "Out of stock",
  total: "Total",
  add: "Add all to my cart",
  kept: "What is in your cart now stays there.",
  some: "Some items could not be added. The rest is in your cart.",
  none: "The items could not be added.",
  toCart: "Go to cart",
}

const tr: typeof en = {
  share: "Sepeti paylaş",
  message: "Sepetime bir göz at:",
  whatsapp: "WhatsApp",
  device: "Paylaş",
  copy: "Bağlantıyı kopyala",
  copied: "Bağlantı kopyalandı.",
  personalized: "Kişiselleştirilmiş ürünler bağlantıya eklenmez.",
  gone: "Bu bağlantı artık çalışmıyor",
  goneHint: "Gönderen kişiden yeni bir bağlantı isteyin.",
  toShop: "Mağazaya git",
  pieces: "Adet:",
  out: "Stokta yok",
  total: "Toplam",
  add: "Tümünü sepetime ekle",
  kept: "Sepetinizdeki ürünler silinmez.",
  some: "Bazı ürünler eklenemedi. Diğerleri sepetinizde.",
  none: "Ürünler sepete eklenemedi.",
  toCart: "Sepete git",
}

/** What visitors of the shop read. */
export const wordsOf = (lang: string) => (lang.startsWith("tr") ? tr : en)

export type Words = ReturnType<typeof wordsOf>
