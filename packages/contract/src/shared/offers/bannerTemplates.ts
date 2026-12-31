import type { z } from "zod"
import { bannerConfig } from "./banner"

type Texts = readonly [en: string, tr: string, ar: string]
type Look = Omit<z.input<typeof bannerConfig>, "text" | "buttonLabel">
type Template = { id: string; name: Texts; text: Texts; button?: Texts; look: Look }

const SHOP: Texts = ["Shop now", "Alışverişe başla", "تسوق الآن"]
const SEE: Texts = ["See the offers", "Fırsatları gör", "شاهد العروض"]

const TEMPLATES: readonly Template[] = [
  {
    id: "plain",
    name: ["Plain message", "Sade duyuru", "رسالة بسيطة"],
    text: [
      "Free returns within 14 days",
      "14 gün içinde ücretsiz iade",
      "إرجاع مجاني خلال 14 يومًا",
    ],
    look: {},
  },
  {
    id: "code",
    name: ["Discount code", "İndirim kodu", "رمز خصم"],
    text: ["10% off your first order", "İlk siparişinde %10 indirim", "خصم 10% على طلبك الأول"],
    look: { code: "WELCOME10", background: "#4338ca", backgroundEnd: "#7c3aed", color: "#ffffff" },
  },
  {
    id: "countdown",
    name: ["Ends tonight", "Bu gece bitiyor", "ينتهي الليلة"],
    text: [
      "Today only: 20% off everything",
      "Yalnız bugün: her şeyde %20 indirim",
      "اليوم فقط: خصم 20% على كل شيء",
    ],
    button: SHOP,
    look: {
      background: "#b91c1c",
      color: "#ffffff",
      buttonColor: "#ffffff",
      buttonTextColor: "#b91c1c",
      countdown: { kind: "day" },
    },
  },
  {
    id: "ticker",
    name: ["Running text", "Kayan yazı", "نص متحرك"],
    text: ["New season is here", "Yeni sezon geldi", "وصل الموسم الجديد"],
    look: { ticker: true, size: "slim", background: "#0f172a", color: "#f8fafc" },
  },
  {
    id: "button",
    name: ["Message with a button", "Düğmeli duyuru", "رسالة مع زر"],
    text: ["The new collection is online", "Yeni koleksiyon yayında", "المجموعة الجديدة متاحة"],
    button: ["Discover", "Keşfet", "اكتشف"],
    look: {
      size: "large",
      background: "#ecfdf5",
      color: "#065f46",
      buttonColor: "#059669",
      buttonTextColor: "#ffffff",
    },
  },
  {
    id: "newYear",
    name: ["New Year", "Yılbaşı", "رأس السنة"],
    text: [
      "New Year sale: gifts for everyone",
      "Yılbaşı indirimi: herkese bir hediye",
      "تخفيضات رأس السنة: هدايا للجميع",
    ],
    button: SEE,
    look: {
      decor: "snow",
      background: "#14532d",
      backgroundEnd: "#166534",
      color: "#ffffff",
      buttonColor: "#ffffff",
      buttonTextColor: "#14532d",
    },
  },
  {
    id: "valentine",
    name: ["Valentine's Day", "Sevgililer Günü", "عيد الحب"],
    text: [
      "Say it with a gift this Valentine's Day",
      "Sevgililer Günü'nde bir hediyeyle söyle",
      "عبّر عن حبك بهدية",
    ],
    button: SHOP,
    look: {
      decor: "hearts",
      background: "#be185d",
      backgroundEnd: "#e11d48",
      color: "#ffffff",
      buttonColor: "#ffffff",
      buttonTextColor: "#be185d",
    },
  },
  {
    id: "blackFriday",
    name: ["Black Friday", "Kasım indirimi", "الجمعة السوداء"],
    text: [
      "Black Friday: the biggest sale of the year",
      "Kasım fırsatları: yılın en büyük indirimi",
      "الجمعة السوداء: أكبر تخفيضات السنة",
    ],
    button: SEE,
    look: {
      decor: "sparkles",
      background: "#0a0a0a",
      color: "#facc15",
      buttonColor: "#facc15",
      buttonTextColor: "#0a0a0a",
    },
  },
  {
    id: "summer",
    name: ["Summer sale", "Yaz indirimi", "تخفيضات الصيف"],
    text: ["Summer sale has started", "Yaz indirimi başladı", "بدأت تخفيضات الصيف"],
    button: SHOP,
    look: {
      decor: "stars",
      background: "#f97316",
      backgroundEnd: "#facc15",
      color: "#431407",
      buttonColor: "#431407",
      buttonTextColor: "#ffffff",
    },
  },
  {
    id: "autumn",
    name: ["Autumn", "Sonbahar", "الخريف"],
    text: [
      "Warm things for cool days",
      "Serin günlere sıcacık ürünler",
      "منتجات دافئة لأيام باردة",
    ],
    look: { decor: "leaves", background: "#9a3412", color: "#ffedd5" },
  },
  {
    id: "birthday",
    name: ["Our birthday", "Doğum günümüz", "عيد ميلادنا"],
    text: [
      "It is our birthday: a present for every order",
      "Bugün doğum günümüz: her siparişe bir hediye",
      "إنه عيد ميلادنا: هدية مع كل طلب",
    ],
    look: { decor: "confetti", background: "#1d4ed8", backgroundEnd: "#0891b2", color: "#ffffff" },
  },
]

const LANGS = ["en", "tr", "ar"]

/** Ready banners to start from, worded in the shop's language; English where there is no wording. */
export const bannerTemplates = (lang: string) => {
  const say = (texts: Texts | undefined) =>
    texts ? texts[Math.max(0, LANGS.indexOf(lang.slice(0, 2)))] : undefined
  return TEMPLATES.map(({ id, name, text, button, look }) => ({
    id,
    name: say(name) ?? name[0],
    config: bannerConfig.parse({
      ...look,
      text: say(text),
      ...(button ? { buttonLabel: say(button), buttonHref: "/" } : {}),
    }),
  }))
}
