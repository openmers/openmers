import { expect, it } from "vitest"
import { readableOn, themeChangesSchema, themeLook } from "./themeSettings"

it("turns settings into the variables of the theme", () => {
  const { appearance, vars, darkVars } = themeLook({
    appearance: "auto",
    primaryColor: "#ffcc00",
    mutedForegroundColor: "#555",
    darkBackgroundColor: "#101820",
    font: "serif",
    radius: 0,
    fontSize: 18,
    productColumns: 2,
    imageShape: "portrait",
    shadow: "none",
  })
  expect(appearance).toBe("auto")
  expect(vars).toMatchObject({
    "--primary": "#ffcc00",
    "--primary-foreground": "#0a0a0a",
    "--muted-foreground": "#555",
    "--radius": "0px",
    "--text-root": "1.125",
    "--product-columns": "2",
    "--product-columns-tablet": "2",
    "--product-image": "4 / 5",
    "--shadow-strength": "0",
  })
  expect(vars["--font-body"]).toMatch(/^Charter.*, serif$/)
  expect(darkVars).toEqual({ "--background": "#101820", "--foreground": "#fafafa" })
})

it("drops what is unknown or not allowed", () => {
  const look = themeLook({
    primaryColor: "red",
    backgroundColor: "#fff;}body{",
    font: "x",
    radius: 900,
    spacing: "1;}",
    primary: "#fff",
    toString: "#fff",
  })
  expect(look).toEqual({ appearance: "light", vars: {}, darkVars: {} })
  for (const stored of [null, "x", ["#fff"]]) expect(themeLook(stored).vars).toEqual({})
})

it("keeps a chosen text color and knows what can be read", () => {
  const { vars } = themeLook({ primaryColor: "#000000", primaryForegroundColor: "#ff0000" })
  expect(vars["--primary-foreground"]).toBe("#ff0000")
  expect([readableOn("#fff"), readableOn("#1a1a1a"), readableOn("#ffe600")]).toEqual([
    "#0a0a0a",
    "#fafafa",
    "#0a0a0a",
  ])
})

it("refuses unknown names and wrong values when settings are changed", () => {
  const ok = (changes: unknown) => themeChangesSchema.safeParse(changes).success
  expect(ok({ primaryColor: "#123456", radius: null })).toBe(true)
  expect([ok({}), ok({ primery: "#123456" }), ok({ radius: 99 }), ok({ font: "Arial" })]).toEqual([
    false,
    false,
    false,
    false,
  ])
})

it("gives the checkout colors and a logo of its own", () => {
  const { vars } = themeLook({
    checkoutBackgroundColor: "#0b2239",
    checkoutButtonColor: "red",
    checkoutLogoPosition: "center",
    checkoutLogoHeight: 60,
  })
  expect(vars).toEqual({
    "--checkout-background": "#0b2239",
    "--checkout-background-foreground": "#fafafa",
    "--checkout-logo-before": "auto",
    "--checkout-logo-after": "auto",
    "--checkout-logo-height": "60px",
  })
})
