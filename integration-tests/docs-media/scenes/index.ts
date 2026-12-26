import type { Scene } from "../scene"
import { catalog } from "./catalog"
import { content } from "./content"
import { features } from "./features"
import { sales } from "./sales"
import { settings } from "./settings"
import { setup } from "./setup"
import { shop } from "./shop"

export const scenes: Scene[] = [
  ...catalog,
  ...sales,
  ...settings,
  ...shop,
  ...content,
  ...setup,
  ...features,
]
