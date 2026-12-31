import type { Scene } from "../scene"
import { catalog } from "./catalog"
import { content } from "./content"
import { features } from "./features"
import { offers } from "./offers"
import { sales } from "./sales"
import { settings } from "./settings"
import { setup } from "./setup"
import { shop } from "./shop"

export const scenes: Scene[] = [
  ...catalog,
  ...sales,
  ...offers,
  ...settings,
  ...shop,
  ...content,
  ...setup,
  ...features,
]
