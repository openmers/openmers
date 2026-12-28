import { readFileSync } from "node:fs"
import {
  colorKey,
  THEME_COLORS,
  THEME_SETTING_KEYS,
  themeLook,
} from "@openmers/contract/themeSettings"
import { expect, it } from "vitest"
import { previewLook } from "./previewLook"
import { lookOf, themeCss } from "./themeCss"

const plain = lookOf(null)
const shop = (query: string) => new URL(`https://shop.test/${query}`)

it("writes light colors, dark colors and everything else apart", () => {
  const look = themeLook({ primaryColor: "#aa0000", darkPrimaryColor: "#ff8888", radius: 4 })
  expect(themeCss(look)).toBe(
    "html:root{--radius:4px}html:root:not(.dark){--primary:#aa0000;--primary-foreground:#fafafa}" +
      "html:root.dark{--primary:#ff8888;--primary-foreground:#0a0a0a}",
  )
  expect(themeCss(plain)).toBe("")
})

it("lets nothing else into the page", () => {
  const vars = { "--a": "red;}body{", "--b": "</style>", "bad key": "#fff", "--c": "#000" }
  expect(themeCss({ ...plain, vars })).toBe("html:root:not(.dark){--c:#000}")
})

it("tries a look on one page only", () => {
  const look = themeLook({ primaryColor: "#aa0000", radius: 4 })
  const live = {
    themeVars: look.vars,
    themeDarkVars: look.darkVars,
    themeAppearance: look.appearance,
  }
  const whole = `?om_theme=${encodeURIComponent('{"radius":20,"font":"x"}')}`
  expect(previewLook(shop(whole), live).vars).toEqual({ "--radius": "20px" })
  expect(previewLook(shop("?om_theme=nonsense"), live).vars).toEqual({})
  expect(previewLook(shop("?om_colors=accent-fee.radius-aa0000"), live).vars).toMatchObject({
    "--primary": "#aa0000",
    "--accent": "#fee",
    "--radius": "4px",
  })
  expect(previewLook(shop(""), live)).toEqual(look)
})

it("has a setting for every color the shop's parts use, and only for those", () => {
  const css = readFileSync(
    new URL("../../../../packages/shop-ui/src/theme.css", import.meta.url),
    "utf8",
  )
  const root = css.slice(css.indexOf(":root {"), css.indexOf(".dark {"))
  const names = [...root.matchAll(/^ {2}--([a-z-]+): oklch/gm)]
    .map((match) => match[1] as string)
    // no page of the shop has a sidebar or a chart
    .filter((name) => !/^(chart|sidebar)/.test(name))
  const own = THEME_COLORS.map((color) => color.replace(/[A-Z]/g, (l) => `-${l.toLowerCase()}`))
  expect(own.sort()).toEqual(names.sort())
  expect(THEME_SETTING_KEYS).toContain(colorKey("primaryForeground", true))
  // the default font and the choice of it are the same
  expect(root).toContain(`--font-body:\n    ${themeLook({ font: "system" }).vars["--font-body"]};`)
})
