import type { ThemeLook } from "@openmers/contract/themeSettings"
import type { ChannelInfo } from "./api"

export type Themed = Pick<ChannelInfo, "themeVars" | "themeDarkVars" | "themeAppearance">

export const lookOf = (info: Themed | null): ThemeLook => ({
  appearance: info?.themeAppearance ?? "light",
  vars: info?.themeVars ?? {},
  darkVars: info?.themeDarkVars ?? {},
})

const NAME = /^--[a-z0-9-]+$/
const VALUE = /^[\w#.,%"/ -]+$/
/** Sizes, fonts and shapes hold on a dark page too; the light colors do not. */
const IS_COLOR = /^#/

const rule = (selector: string, vars: [string, string][]) =>
  vars.length > 0 ? `${selector}{${vars.map(([name, value]) => `${name}:${value}`).join(";")}}` : ""

/** The style sheet of a look; `html` before `:root` lets it win over the theme's own values. */
export function themeCss({ vars, darkVars }: ThemeLook): string {
  const entries = (all: Record<string, string>) =>
    Object.entries(all).filter(([name, value]) => NAME.test(name) && VALUE.test(value))
  const all = entries(vars)
  return [
    rule(
      "html:root",
      all.filter(([, value]) => !IS_COLOR.test(value)),
    ),
    rule(
      "html:root:not(.dark)",
      all.filter(([, value]) => IS_COLOR.test(value)),
    ),
    rule("html:root.dark", entries(darkVars)),
  ].join("")
}
