import "./style.css"
import type { ShopLook } from "@openmers/contract/appFrame"
import { Alert, AlertDescription } from "@openmers/shop-ui/components/alert"
import { DirectionProvider } from "@openmers/shop-ui/components/direction"
import { kitHosts } from "../appFrame/kitHosts"
import { startFrame } from "../appFrame/startFrame"
import { loadKits } from "./loadKits"

const { documentElement: page } = document

/** The colours, corners and font of the shop's own page, in the names of shadcn/ui. */
function follow({ vars, dark }: ShopLook): void {
  for (const [name, value] of Object.entries(vars)) page.style.setProperty(name, value)
  page.classList.toggle("dark", dark === true)
}

const RIGHT_TO_LEFT = /^(ar|fa|he|ur)\b/

startFrame({
  kits: loadKits,
  prepare: ({ props, shop }) => {
    if (typeof props?.lang === "string") {
      page.lang = props.lang
      page.dir = RIGHT_TO_LEFT.test(props.lang) ? "rtl" : "ltr"
    }
    if (shop) follow(shop)
  },
  onTheme: follow,
  wrap: (content) => (
    <DirectionProvider dir={page.dir === "rtl" ? "rtl" : "ltr"}>
      {/* room for the ring of a focused control; the page around makes up for it (AppView.astro) */}
      <div className="p-1">{content}</div>
    </DirectionProvider>
  ),
  problem: (text) => (
    <Alert variant="destructive">
      <AlertDescription>{text}</AlertDescription>
    </Alert>
  ),
  hosts: kitHosts,
})
