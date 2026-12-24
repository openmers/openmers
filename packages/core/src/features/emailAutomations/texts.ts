import type { AutomationKind } from "./types"

type Mail = { subject: string; body: string }

const shop = (text: string) => `<p><a href="/">${text}</a></p>`

const TEXTS: Record<"en" | "tr", Record<AutomationKind, Mail>> = {
  en: {
    welcome: {
      subject: "Welcome, glad you are here",
      body: `<h2>Welcome</h2><p>Thank you for joining us. You will be among the first to hear about new products and offers.</p>${shop("Have a look around")}`,
    },
    first_order: {
      subject: "Thank you for your first order",
      body: `<h2>Thank you</h2><p>Your first order means a lot to us. If anything is not as you expected, just reply to this e-mail.</p>${shop("Visit the shop")}`,
    },
    second_order: {
      subject: "Something else you may like",
      body: `<h2>Picked for you</h2><p>We hope you enjoy your order. Here is what other customers like to add next.</p>${shop("See what is new")}`,
    },
    win_back: {
      subject: "We have missed you",
      body: `<h2>It has been a while</h2><p>A lot has changed since your last order. Come and see what is new.</p>${shop("Visit the shop")}`,
    },
  },
  tr: {
    welcome: {
      subject: "Hoş geldin, aramıza katıldığın için mutluyuz",
      body: `<h2>Hoş geldin</h2><p>Aramıza katıldığın için teşekkürler. Yeni ürünleri ve fırsatları ilk öğrenenlerden olacaksın.</p>${shop("Mağazaya göz at")}`,
    },
    first_order: {
      subject: "İlk siparişin için teşekkürler",
      body: `<h2>Teşekkürler</h2><p>İlk siparişin bizim için çok değerli. Beklediğin gibi olmayan bir şey varsa bu e-postayı yanıtlaman yeterli.</p>${shop("Mağazaya git")}`,
    },
    second_order: {
      subject: "Bunları da beğenebilirsin",
      body: `<h2>Senin için seçtik</h2><p>Umarız siparişinden memnunsundur. Diğer müşterilerin sonraki tercihlerine göz at.</p>${shop("Yenilikleri gör")}`,
    },
    win_back: {
      subject: "Seni özledik",
      body: `<h2>Uzun zaman oldu</h2><p>Son siparişinden beri çok şey değişti. Gel, yeniliklere bak.</p>${shop("Mağazaya git")}`,
    },
  },
}

/** The built-in text in the shop's language; English where there is none. */
export const defaultMail = (kind: AutomationKind, lang: string): Mail =>
  TEXTS[lang.toLowerCase().startsWith("tr") ? "tr" : "en"][kind]
