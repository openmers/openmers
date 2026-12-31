import type { z } from "zod"
import { bundleConfig } from "./bundle"
import { say, type Texts } from "./texts"

type Input = z.input<typeof bundleConfig>

const POPULAR: Texts = ["Most popular", "En çok tercih edilen", "الأكثر طلبًا"]
const BEST: Texts = ["Best price", "En uygun fiyat", "أفضل سعر"]
const SHIPPING: Texts = ["with free shipping", "ücretsiz kargoyla", "مع شحن مجاني"]

type Template = { id: string; name: Texts; heading: Texts; make: (lang: string) => Input }

const TEMPLATES: readonly Template[] = [
  {
    id: "quantity",
    name: ["Buy more, pay less", "Çok al, az öde", "اشتر أكثر وادفع أقل"],
    heading: ["Buy more, pay less", "Çok al, az öde", "اشتر أكثر وادفع أقل"],
    make: (lang) => ({
      tiers: [
        { quantity: 1 },
        { quantity: 2, discount: "percent", bp: 1000, selected: true, badge: say(lang, POPULAR) },
        { quantity: 3, discount: "percent", bp: 1500, badge: say(lang, BEST) },
      ],
    }),
  },
  {
    id: "free",
    name: ["Buy one, get one free", "Bir alana bir bedava", "اشتر واحدًا واحصل على آخر"],
    heading: ["The second one is on us", "İkincisi bizden", "الثاني هدية منا"],
    make: (lang) => ({
      layout: "grid",
      tiers: [
        { quantity: 1 },
        { quantity: 2, discount: "free", free: 1, selected: true, badge: say(lang, POPULAR) },
      ],
    }),
  },
  {
    id: "shipping",
    name: ["Free shipping from three", "Üç alana ücretsiz kargo", "شحن مجاني من ثلاثة"],
    heading: ["Free shipping from three", "Üç alana ücretsiz kargo", "شحن مجاني من ثلاثة"],
    make: (lang) => ({
      tiers: [
        { quantity: 1 },
        { quantity: 2, discount: "percent", bp: 500 },
        {
          quantity: 3,
          discount: "percent",
          bp: 1000,
          shipping: true,
          selected: true,
          subtitle: say(lang, SHIPPING),
        },
      ],
    }),
  },
  {
    id: "set",
    name: ["Product set", "Ürün seti", "مجموعة منتجات"],
    heading: ["Better together", "Birlikte daha uygun", "معًا أفضل"],
    make: () => ({ mode: "set", tiers: [{ discount: "percent", bp: 1500 }] }),
  },
  {
    id: "mix",
    name: ["Mix and match", "Karıştır, eşleştir", "امزج ونسّق"],
    heading: ["Pick any three", "İstediğin üçünü seç", "اختر أي ثلاثة"],
    make: () => ({
      mode: "mix",
      tiers: [
        { quantity: 3, discount: "percent", bp: 1000 },
        { quantity: 5, discount: "percent", bp: 1500 },
      ],
    }),
  },
]

/** Ready offers to start from; a set and a mix still need their products. */
export const bundleTemplates = (lang: string) =>
  TEMPLATES.map(({ id, name, heading, make }) => ({
    id,
    name: say(lang, name),
    config: bundleConfig.parse({ heading: say(lang, heading), ...make(lang) }),
  }))
