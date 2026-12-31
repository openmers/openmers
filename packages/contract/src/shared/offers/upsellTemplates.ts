import type { z } from "zod"
import { say, type Texts } from "./texts"
import { upsellConfig } from "./upsell"

type Template = {
  id: string
  name: Texts
  hint: Texts
  heading: Texts
  look: z.input<typeof upsellConfig>
}

const TEMPLATES: readonly Template[] = [
  {
    id: "together",
    name: ["Goes well with it", "Yanına yakışır", "يناسبه"],
    hint: [
      "Matching products to tick above the add to cart button.",
      "Sepete ekle düğmesinin üstünde işaretlenen uyumlu ürünler.",
      "منتجات مناسبة يمكن تحديدها فوق زر الإضافة إلى السلة.",
    ],
    heading: ["Goes well with it", "Yanına yakışır", "يناسبه"],
    look: {},
  },
  {
    id: "protect",
    name: ["Care and protection", "Bakım ve koruma", "العناية والحماية"],
    hint: [
      "A switch adds care products or a longer warranty.",
      "Tek anahtarla bakım ürünü veya ek garanti eklenir.",
      "مفتاح يضيف منتجات العناية أو ضمانًا أطول.",
    ],
    heading: ["Make it last longer", "Ömrünü uzat", "اجعله يدوم أطول"],
    look: { control: "switch", accent: "#16a34a" },
  },
  {
    id: "row",
    name: ["Side by side", "Yan yana", "جنبًا إلى جنب"],
    hint: [
      "Extras in a row that is swiped sideways, with large pictures.",
      "Yana kaydırılan, büyük resimli ek ürünler.",
      "منتجات إضافية بصور كبيرة تُمرَّر جانبيًا.",
    ],
    heading: ["Others add these too", "Bunu alanlar bunları da ekliyor", "يضيف الآخرون هذه أيضًا"],
    look: { layout: "scroll" },
  },
]

/** Ready ones to start from; the extras themselves are still to be chosen. */
export const upsellTemplates = (lang: string) =>
  TEMPLATES.map(({ id, name, hint, heading, look }) => ({
    id,
    name: say(lang, name),
    hint: say(lang, hint),
    config: upsellConfig.parse({ heading: say(lang, heading), ...look }),
  }))
