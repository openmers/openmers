import type { z } from "zod"
import { cartConfig } from "./cart"
import { say, type Texts } from "./texts"

type Look = Omit<z.input<typeof cartConfig>, "tiers" | "topText" | "note">
type Template = { id: string; name: Texts; topText?: Texts; note?: Texts; look: Look }

const RETURNS: Texts = [
  "Easy returns within 14 days",
  "14 gün içinde kolay iade",
  "إرجاع سهل خلال 14 يومًا",
]
const SAFE: Texts = ["Safe payment", "Güvenli ödeme", "دفع آمن"]
const SHIPPING: Texts = ["Free shipping", "Ücretsiz kargo", "شحن مجاني"]
const TEN: Texts = ["10% off", "%10 indirim", "خصم 10%"]

const TEMPLATES: readonly Template[] = [
  { id: "minimal", name: ["Minimal", "Sade", "بسيط"], look: { progressLook: "bar" } },
  {
    id: "elegant",
    name: ["Elegant", "Zarif", "أنيق"],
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
  TEMPLATES.map(({ id, name, topText, note, look }) => {
    const tiers: z.input<typeof cartConfig>["tiers"] = [
      { at: 2, reward: "shipping", label: say(lang, SHIPPING) },
      { at: 4, reward: "percent", bp: 1000, label: say(lang, TEN) },
    ]
    return {
      id,
      name: say(lang, name),
      config: cartConfig.parse({
        ...look,
        basis: "quantity",
        tiers,
        topText: topText && say(lang, topText),
        note: note && say(lang, note),
      }),
    }
  })
