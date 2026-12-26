import type { AppPage } from "@openmers/contract/appFrame"
import * as utils from "@openmers/ui/utils"
import { usedOf } from "./usedOf"

/** Export → component folder, written by `uiParts.ts` when the admin is built. */
declare const __UI_PARTS__: Record<string, string>

type Part = Record<string, unknown>

/** What nearly every app shows: it comes with the frame, everything else when an app uses it. */
export const common = Object.values(
  import.meta.glob<Part>(
    "../../../../packages/ui/src/components/{alert,badge,button,container,heading,input,label,skeleton,text}/index.ts",
    { eager: true },
  ),
)
const parts = import.meta.glob<Part>("../../../../packages/ui/src/components/*/index.ts")

/** The parts of `@openmers/ui` the scripts use. */
export async function loadUi({ modules }: AppPage): Promise<Part> {
  const used = usedOf(modules)
  if (!used) return import("@openmers/ui")
  const folders = new Set([...used].flatMap((name) => __UI_PARTS__[name] ?? []))
  const loaded = await Promise.all(
    [...folders].map((folder) =>
      parts[`../../../../packages/ui/src/components/${folder}/index.ts`]?.(),
    ),
  )
  return Object.assign({}, utils, ...common, ...loaded)
}
