declare namespace App {
  interface Locals {
    /** Language of the page address, and the one without a prefix. */
    lang: string
    defaultLang: string
    /** Translates a text that arrives in English into the page's language (`lib/i18n.ts`). */
    t: typeof import("./lib/i18n").t
    /** A short text of the merchant (menu label, method name) in the page's language. */
    own: (text: string) => string
    /** Set when the visitor sees the page of a closed shop. */
    closed?: import("./lib/closedShop").ClosedShop
  }
}
