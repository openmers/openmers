import type { z } from "zod"
import { say, type Texts } from "./texts"
import { upsellConfig } from "./upsell"

type Template = { id: string; name: Texts; heading: Texts; look: z.input<typeof upsellConfig> }

const TEMPLATES: readonly Template[] = [
  {
    id: "together",
    name: ["Goes well with it", "Yanına yakışır", "يناسبه"],
    heading: ["Goes well with it", "Yanına yakışır", "يناسبه"],
    look: {},
  },
  {
    id: "protect",
    name: ["Care and protection", "Bakım ve koruma", "العناية والحماية"],
    heading: ["Make it last longer", "Ömrünü uzat", "اجعله يدوم أطول"],
    look: { control: "switch", accent: "#16a34a" },
  },
  {
    id: "row",
    name: ["Side by side", "Yan yana", "جنبًا إلى جنب"],
    heading: ["Others add these too", "Bunu alanlar bunları da ekliyor", "يضيف الآخرون هذه أيضًا"],
    look: { layout: "scroll" },
  },
]

/** Ready ones to start from; the extras themselves are still to be chosen. */
export const upsellTemplates = (lang: string) =>
  TEMPLATES.map(({ id, name, heading, look }) => ({
    id,
    name: say(lang, name),
    config: upsellConfig.parse({ heading: say(lang, heading), ...look }),
  }))
