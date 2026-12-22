declare namespace App {
  interface Locals {
    /** Translates theme text into the page's language (`lib/i18n.ts`). */
    t: import("./lib/i18n").Translate
  }
}
