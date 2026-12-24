import { localeOf } from "../../lib/locale"
import { m } from "../../paraglide/messages.js"

/** What a new shop's first price list, warehouse and menus are called, in the shop's language. */
export function starterNames(lang: string) {
  const t = { locale: localeOf(lang) }
  return {
    prices: m.setup_prices({}, t),
    warehouse: m.setup_warehouse({}, t),
    mainMenu: m.setup_main_menu({}, t),
    footerMenu: m.setup_footer_menu({}, t),
  }
}
