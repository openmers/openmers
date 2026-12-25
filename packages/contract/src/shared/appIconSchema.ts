import { z } from "zod"
import { APP_COLORS, APP_GLYPHS } from "./appIcon"

export const appIconSchema = z.object({ glyph: z.enum(APP_GLYPHS), color: z.enum(APP_COLORS) })
