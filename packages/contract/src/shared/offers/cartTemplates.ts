import type { z } from "zod"
import { cartConfig } from "./cart"
import { say, type Texts } from "./texts"

type Look = Omit<z.input<typeof cartConfig>, "tiers" | "topText" | "note">
type Template = { id: string; name: Texts; hint: Texts; topText?: Texts; note?: Texts; look: Look }

const RETURNS: Texts = [
  "Easy returns within 14 days",
  "14 gün içinde kolay iade",
  "إرجاع سهل خلال 14 يومًا",
]
const SAFE: Texts = ["Safe payment", "Güvenli ödeme", "دفع آمن"]
const SHIPPING: Texts = ["Free shipping", "Ücretsiz kargo", "شحن مجاني"]
const TEN: Texts = ["10% off", "%10 indirim", "خصم 10%"]

const TEMPLATES: readonly Template[] = [
  {
    id: "minimal",
    name: ["Minimal", "Sade", "بسيط"],
    hint: [
      "A plain cart with one bar that fills up to the rewards.",
      "Ödüllere doğru dolan tek çubuklu sade sepet.",
      "سلة بسيطة بشريط واحد يمتلئ نحو المكافآت.",
    ],
    look: { progressLook: "bar" },
  },
  {
    id: "elegant",
    name: ["Elegant", "Zarif", "أنيق"],
    hint: [
      "Warm tones, rewards as steps, a line about easy returns.",
      "Sıcak tonlar, adım adım ödüller ve kolay iade satırı.",
      "ألوان دافئة ومكافآت كخطوات وسطر عن سهولة الإرجاع.",
    ],
    topText: RETURNS,
    note: SAFE,
    look: {
      progressLook: "steps",
      background: "#faf7f2",
      color: "#292524",
      accent: "#a16207",
      buttonColor: "#292524",
      buttonTextColor: "#faf7f2",
    },
  },
  {
    id: "blush",
    name: ["Blush", "Pudra", "وردي"],
    hint: [
      "Soft pink with a bar in parts, one for each reward.",
      "Her ödül için ayrı bölmesi olan pudra pembesi sepet.",
      "وردي ناعم بشريط مقسّم لكل مكافأة.",
    ],
    topText: RETURNS,
    look: {
      progressLook: "segments",
      background: "#fff1f2",
      color: "#4c0519",
      accent: "#e11d48",
      buttonColor: "#e11d48",
      buttonTextColor: "#ffffff",
    },
  },
  {
    id: "dark",
    name: ["Dark", "Koyu", "داكن"],
    hint: [
      "A dark cart with bright green rewards and button.",
      "Parlak yeşil ödüller ve düğmeyle koyu sepet.",
      "سلة داكنة بمكافآت وزر أخضر لامع.",
    ],
    note: SAFE,
    look: {
      progressLook: "steps",
      background: "#111827",
      color: "#f9fafb",
      accent: "#34d399",
      buttonColor: "#34d399",
      buttonTextColor: "#064e3b",
    },
  },
]

/** Ready carts to start from. Rewards start with two pieces and four, which holds in any currency. */
export const cartTemplates = (lang: string) =>
  TEMPLATES.map(({ id, name, hint, topText, note, look }) => {
    const tiers: z.input<typeof cartConfig>["tiers"] = [
      { at: 2, reward: "shipping", label: say(lang, SHIPPING) },
      { at: 4, reward: "percent", bp: 1000, label: say(lang, TEN) },
    ]
    return {
      id,
      name: say(lang, name),
      hint: say(lang, hint),
      config: cartConfig.parse({
        ...look,
        basis: "quantity",
        tiers,
        topText: topText && say(lang, topText),
        note: note && say(lang, note),
      }),
    }
  })
