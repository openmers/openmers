import type { z } from "zod"
import { afterConfig, type afterStep } from "./after"
import { say, type Texts } from "./texts"

type Step = { heading: Texts; text?: Texts; look: z.input<typeof afterStep> }
type Template = { id: string; name: Texts; steps: Step[]; look?: z.input<typeof afterConfig> }

const TEMPLATES: readonly Template[] = [
  {
    id: "one",
    name: ["One last offer", "Son bir teklif", "عرض أخير"],
    steps: [
      {
        heading: ["Add this for 20% less", "Bunu %20 indirimle ekle", "أضف هذا بخصم 20%"],
        text: [
          "Only now, right after your order.",
          "Yalnız şimdi, siparişinin hemen ardından.",
          "الآن فقط، بعد طلبك مباشرة.",
        ],
        look: { bp: 2000, shipping: true },
      },
    ],
  },
  {
    id: "cheaper",
    name: ["If not, a cheaper one", "Hayır diyene daha uygunu", "إن رُفض فعرض أرخص"],
    steps: [
      {
        heading: ["Goes well with your order", "Siparişine çok yakışır", "يناسب طلبك"],
        look: { bp: 1500 },
      },
      {
        heading: ["How about this one?", "Peki ya bu?", "وماذا عن هذا؟"],
        text: ["Smaller, and at a better price.", "Daha küçük, daha uygun.", "أصغر وبسعر أفضل."],
        look: { when: "declined", bp: 3000 },
      },
    ],
  },
  {
    id: "ladder",
    name: ["Three in a row", "Üç teklif art arda", "ثلاثة عروض متتالية"],
    steps: [
      {
        heading: ["Complete your order", "Siparişini tamamla", "أكمل طلبك"],
        look: { bp: 1500 },
      },
      {
        heading: ["One more, for even less", "Bir tane daha, daha da uygun", "واحد آخر بسعر أقل"],
        look: { when: "accepted", bp: 2500 },
      },
      {
        heading: ["Before you go", "Gitmeden önce", "قبل أن تذهب"],
        look: { when: "declined", bp: 3000, shipping: true },
      },
    ],
    look: { accent: "#16a34a", accentText: "#ffffff" },
  },
]

/** Ready ones to start from; the products are still to be chosen. */
export const afterTemplates = (lang: string) =>
  TEMPLATES.map(({ id, name, steps, look }) => ({
    id,
    name: say(lang, name),
    config: afterConfig.parse({
      ...look,
      steps: steps.map((step) => ({
        ...step.look,
        heading: say(lang, step.heading),
        text: step.text ? say(lang, step.text) : "",
      })),
    }),
  }))
