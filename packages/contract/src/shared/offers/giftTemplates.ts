import type { z } from "zod"
import { giftConfig } from "./gift"
import { say, type Texts } from "./texts"

type Template = {
  id: string
  name: Texts
  hint: Texts
  heading: Texts
  look: z.input<typeof giftConfig>
}

const TEMPLATES: readonly Template[] = [
  {
    id: "withProduct",
    name: ["Gift with a product", "Ürünle birlikte hediye", "هدية مع المنتج"],
    hint: [
      "Buying a product puts a free gift into the cart.",
      "Ürünü alanın sepetine hediyesi kendiliğinden eklenir.",
      "شراء المنتج يضيف هدية مجانية إلى السلة.",
    ],
    heading: ["A gift comes with it", "Yanında hediyesi var", "معه هدية"],
    look: {},
  },
  {
    id: "threeItems",
    name: ["Gift from three items", "Üç ürüne hediye", "هدية من ثلاثة منتجات"],
    hint: [
      "The gift comes once three items are in the cart.",
      "Sepette üç ürün olunca hediye gelir.",
      "تأتي الهدية عند وجود ثلاثة منتجات في السلة.",
    ],
    heading: ["Take three, get a gift", "Üç al, hediyeni kap", "خذ ثلاثة واحصل على هدية"],
    look: {
      at: 3,
      accent: "#be123c",
      accentText: "#ffffff",
      background: "#fff1f2",
      color: "#4c0519",
    },
  },
  {
    id: "seasonal",
    name: ["Seasonal gift", "Yılbaşı hediyesi", "هدية الموسم"],
    hint: [
      "A gift with every order for the holidays, in green.",
      "Yılbaşında her siparişe yeşil tonlarda bir hediye.",
      "هدية مع كل طلب في موسم الأعياد بالأخضر.",
    ],
    heading: ["A little something from us", "Bizden küçük bir hediye", "هدية صغيرة منا"],
    look: { accent: "#166534", accentText: "#ffffff", background: "#f0fdf4", color: "#052e16" },
  },
]

/** Ready ones to start from; what is given is still to be chosen. */
export const giftTemplates = (lang: string) =>
  TEMPLATES.map(({ id, name, hint, heading, look }) => ({
    id,
    name: say(lang, name),
    hint: say(lang, hint),
    config: giftConfig.parse({ heading: say(lang, heading), ...look }),
  }))
