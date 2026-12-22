export type LegalTemplate = { key: string; title: string; slug: string; bodyMd: string }

const NOTICE =
  "> DRAFT, NOT LEGAL TEXT. Replace every [bracketed] placeholder and have a qualified lawyer review this page before you publish it.\n\n"

const NOTICE_TR =
  "> TASLAKTIR, HUKUKİ METİN DEĞİLDİR (NOT LEGAL TEXT). Köşeli parantezli yerleri doldurun ve yayımlamadan önce bir avukata inceletin.\n\n"

/** Starter drafts for the legal pages a store usually needs; they are suggestions, never published as is. */
export const LEGAL_TEMPLATES: readonly LegalTemplate[] = [
  {
    key: "privacy",
    title: "Privacy policy",
    slug: "privacy-policy",
    bodyMd: `${NOTICE}## Who we are\n[Company name, address, contact e-mail]\n\n## What we collect\n[Account, order, delivery and payment details; cookies]\n\n## Why and how long\n[Purposes, legal basis, retention periods]\n\n## Who we share it with\n[Payment provider, carriers, e-mail provider]\n\n## Your rights\n[Access, correction, deletion, objection; how to contact us]\n`,
  },
  {
    key: "returns",
    title: "Returns and refunds",
    slug: "returns-and-refunds",
    bodyMd: `${NOTICE}## Return window\n[Number of days from delivery]\n\n## Condition of goods\n[Unused, original packaging, exclusions]\n\n## How to return\n[Steps, return address, who pays shipping]\n\n## Refunds\n[Refund method and how many days after we receive the goods]\n`,
  },
  {
    key: "distance-sales",
    title: "Distance sales agreement",
    slug: "distance-sales-agreement",
    bodyMd: `${NOTICE}## Parties\n[Seller details and buyer details]\n\n## Goods and price\n[Description, total price, taxes, delivery cost]\n\n## Delivery\n[Delivery time and method]\n\n## Right of withdrawal\n[Withdrawal period, how to exercise it, exceptions]\n\n## Disputes\n[Competent authority or court]\n`,
  },
  {
    key: "privacy-tr",
    title: "Gizlilik ve KVKK aydınlatma metni",
    slug: "gizlilik-ve-kvkk",
    bodyMd: `${NOTICE_TR}## Veri sorumlusu\n[Şirket unvanı, adres, MERSİS no, e-posta]\n\n## Topladığımız veriler\n[Hesap, sipariş, teslimat ve ödeme bilgileri; çerezler]\n\n## Amaç, hukuki sebep ve süre\n[Hangi veri, neden, hangi hukuki sebeple, ne kadar süre]\n\n## Kimlerle paylaşıyoruz\n[Ödeme kuruluşu, kargo firması, e-posta ve SMS sağlayıcısı; yurt dışına aktarım varsa belirtin]\n\n## Haklarınız\n[Bilgi alma, düzeltme, silme, itiraz; başvuru yolu]\n`,
  },
  {
    key: "returns-tr",
    title: "Cayma hakkı ve iade",
    slug: "cayma-hakki-ve-iade",
    bodyMd: `${NOTICE_TR}## Cayma süresi\n[Teslimden itibaren gün sayısı]\n\n## Cayma hakkının olmadığı ürünler\n[Kişiye özel üretilenler, çabuk bozulanlar, ambalajı açılan hijyen ürünleri]\n\n## Nasıl iade edilir\n[Bildirim yolu, iade adresi, anlaşmalı kargo, kargo ücretini kim öder]\n\n## Geri ödeme\n[Ödeme yöntemi ve kaç gün içinde]\n`,
  },
  {
    key: "distance-sales-tr",
    title: "Ön bilgilendirme formu ve mesafeli satış sözleşmesi",
    slug: "mesafeli-satis-sozlesmesi",
    bodyMd: `${NOTICE_TR}Alıcı, ürün, fiyat ve teslimat adresi her siparişte bu metnin üstüne kendiliğinden eklenir.\n\n## Satıcı\n[Unvan, açık adres, telefon, e-posta, MERSİS no]\n\n## Konu\n[Alıcının elektronik ortamda sipariş verdiği, yukarıda yazılı ürünlerin satışı ve teslimi]\n\n## Ödeme ve teslimat\n[Ödeme şekli, teslimat süresi ve şekli, kargo ücreti, teslim edilememe durumu]\n\n## Cayma hakkı\n[Süre, kullanma şekli, iade için anlaşmalı kargo, masrafı kimin ödeyeceği, geri ödeme süresi]\n\n## Cayma hakkının kullanılamayacağı ürünler\n[Varsa hangi ürünler ve neden]\n\n## Şikâyet ve uyuşmazlık\n[Şikâyet için iletişim yolu; yetkili tüketici hakem heyeti ve tüketici mahkemesi]\n`,
  },
]
