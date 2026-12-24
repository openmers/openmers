import type { Scene } from "../scene"
import { catalog } from "./catalog"
import { sales } from "./sales"
import { settings } from "./settings"

export const scenes: Scene[] = [...catalog, ...sales, ...settings]
