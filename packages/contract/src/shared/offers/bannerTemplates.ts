import type { z } from "zod"
import { bannerConfig } from "./banner"
import { say, type Texts } from "./texts"

type Look = Omit<z.input<typeof bannerConfig>, "text" | "buttonLabel">
type Template = { id: string; name: Texts; hint: Texts; text: Texts; button?: Texts; look: Look }

const SHOP: Texts = ["Shop now", "Alışverişe başla", "تسوق الآن"]
const SEE: Texts = ["See the offers", "Fırsatları gör", "شاهد العروض"]

const TEMPLATES: readonly Template[] = [
  {
    id: "plain",
    name: ["Plain message", "Sade duyuru", "رسالة بسيطة"],
    hint: [
      "One calm sentence at the top of every page.",
      "Her sayfanın üstünde sade bir cümle.",
      "جملة هادئة أعلى كل صفحة.",
    ],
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
    hint: [
      "A code that is copied with one tap.",
      "Tek dokunuşla kopyalanan indirim kodu.",
      "رمز يُنسخ بلمسة واحدة.",
    ],
    text: ["10% off your first order", "İlk siparişinde %10 indirim", "خصم 10% على طلبك الأول"],
    look: { code: "WELCOME10", background: "#4338ca", backgroundEnd: "#7c3aed", color: "#ffffff" },
  },
  {
    id: "countdown",
    name: ["Ends tonight", "Bu gece bitiyor", "ينتهي الليلة"],
    hint: [
      "Counts down to midnight, with a button to the offers.",
      "Gece yarısına kadar sayar, düğmesi fırsatlara götürür.",
      "يعدّ تنازليًا حتى منتصف الليل مع زر للعروض.",
    ],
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
    hint: [
      "A slim strip whose text keeps running.",
      "Yazısı durmadan akan ince şerit.",
      "شريط رفيع بنص متحرك باستمرار.",
    ],
    text: ["New season is here", "Yeni sezon geldi", "وصل الموسم الجديد"],
    look: { ticker: true, size: "slim", background: "#0f172a", color: "#f8fafc" },
  },
  {
    id: "button",
    name: ["Message with a button", "Düğmeli duyuru", "رسالة مع زر"],
    hint: [
      "A taller strip with a button to a page of yours.",
      "Seçtiğiniz sayfaya götüren düğmeli, geniş şerit.",
      "شريط أعرض بزر إلى صفحة من اختيارك.",
    ],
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
    hint: [
      "Green, with snow falling behind the text.",
      "Yeşil zemin, yazının arkasında kar taneleri.",
      "أخضر مع ثلج خلف النص.",
    ],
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
    hint: [
      "Pink to red, with hearts.",
      "Pembeden kırmızıya, kalplerle.",
      "من الوردي إلى الأحمر مع قلوب.",
    ],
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
    hint: [
      "Black and yellow, for the biggest sale of the year.",
      "Yılın en büyük indirimi için siyah ve sarı.",
      "أسود وأصفر لأكبر تخفيضات السنة.",
    ],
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
    hint: [
      "Orange to yellow, with stars.",
      "Turuncudan sarıya, yıldızlarla.",
      "من البرتقالي إلى الأصفر مع نجوم.",
    ],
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
    hint: [
      "Warm brown with falling leaves.",
      "Dökülen yapraklarla sıcak kahverengi.",
      "بني دافئ مع أوراق متساقطة.",
    ],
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
    hint: [
      "Blue with confetti, for the day your shop opened.",
      "Mağazanızın doğum günü için konfetili mavi.",
      "أزرق مع قصاصات احتفالية لعيد ميلاد متجرك.",
    ],
    text: [
      "It is our birthday: a present for every order",
      "Bugün doğum günümüz: her siparişe bir hediye",
      "إنه عيد ميلادنا: هدية مع كل طلب",
    ],
    look: { decor: "confetti", background: "#1d4ed8", backgroundEnd: "#0891b2", color: "#ffffff" },
  },
]

/** Ready banners to start from, worded in the shop's language. */
export const bannerTemplates = (lang: string) =>
  TEMPLATES.map(({ id, name, hint, text, button, look }) => ({
    id,
    name: say(lang, name),
    hint: say(lang, hint),
    config: bannerConfig.parse({
      ...look,
      text: say(lang, text),
      ...(button ? { buttonLabel: say(lang, button), buttonHref: "/" } : {}),
    }),
  }))
