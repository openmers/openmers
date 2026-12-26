import type { ShopLook } from "@openmers/contract/appFrame"

const COLORS = [
  ...["background", "foreground", "border", "input", "ring", "destructive"],
  ...["card", "popover", "primary", "secondary", "muted", "accent"].flatMap((name) => [
    name,
    `${name}-foreground`,
  ]),
  ...[1, 2, 3, 4, 5].map((n) => `chart-${n}`),
]
/** The shadcn/ui tokens a theme sets; small apps get them from the page they are shown on. */
const TOKENS = [...COLORS, "radius", "font-body"].map((name) => `--${name}`)

/** What the theme looks like right now, whatever set it: its CSS, the shop's colours or dark mode. */
export function shopLook(page: HTMLElement = document.documentElement): ShopLook {
  const style = getComputedStyle(page)
  const vars = TOKENS.map((name) => [name, style.getPropertyValue(name).trim()] as const)
  return {
    vars: Object.fromEntries(vars.filter(([, value]) => value !== "")),
    dark: page.classList.contains("dark"),
  }
}

/** Tells of every later change, e.g. a switch to dark mode. */
export function watchShopLook(changed: (look: ShopLook) => void): () => void {
  let last = JSON.stringify(shopLook())
  const check = () => {
    const look = shopLook()
    const now = JSON.stringify(look)
    if (now === last) return
    last = now
    changed(look)
  }
  const page = new MutationObserver(check)
  page.observe(document.documentElement, { attributes: true })
  const system = matchMedia("(prefers-color-scheme: dark)")
  system.addEventListener("change", check)
  return () => {
    page.disconnect()
    system.removeEventListener("change", check)
  }
}
