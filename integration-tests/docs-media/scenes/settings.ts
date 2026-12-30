import { cpSync, mkdtempSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { slug } from "../demo"
import type { Scene } from "../scene"

/** Tasks of the pages about settings. */
export const settings: Scene[] = [
  {
    id: "market",
    film: async ({ cam, menu, link, button, id, say }) => {
      await menu("/settings/markets")
      await cam.click(link("new_market"))
      await cam.type(id("market-name"), say("United States", "Avrupa"))
      await cam.choose(id("market-currency"), say("US Dollar", "Euro"))
      await cam.choose(id("market-lang"), say("English", "Türkçe"))
      await cam.still(id("market-currency"))
      await cam.click(button("save"), 1500)
    },
  },
  {
    id: "language",
    film: async ({ page, cam, menu, button, say }) => {
      await menu("/settings/languages")
      await cam.click(button("add_language"))
      await cam.type(
        page.locator("[role=dialog] input, [cmdk-input]").first(),
        say("French", "Fransızca"),
      )
      await cam.still()
      await cam.click(page.getByText(say("French", "Fransızca"), { exact: true }).last(), 1500)
    },
  },
  {
    id: "payment",
    film: async ({ cam, menu, link, id, say }) => {
      await menu("/settings/payments")
      await cam.click(link("new_payment_method"))
      await cam.type(id("name"), say("Bank transfer", "Havale / EFT"))
      await cam.type(id("code"), "bank-transfer")
      await cam.still(id("name"))
    },
  },
  {
    id: "shipping",
    film: async ({ cam, menu, link, button, id, say }) => {
      await menu("/settings/shipping")
      await cam.click(link("new_shipping_method"))
      await cam.type(id("name"), say("Express", "Hızlı kargo"))
      await cam.type(id("description"), say("Next business day", "Ertesi iş günü"))
      await cam.type(id("calc-amount"), say("9.90", "149"))
      await cam.still(id("calc-amount"))
      await cam.click(button("create"), 1500)
    },
  },
  {
    id: "delivery-rule",
    film: async ({ page, cam, menu, link, button, id, t, say }) => {
      await menu("/settings/shipping")
      await cam.click(link("new_delivery_rule"))
      await cam.type(id("rule-name"), say("Islands", "Adalar"))
      await cam.choose(id("rule-action"), t("rename_methods"))
      await cam.type(id("rule-title"), say("By ferry", "Feribotla"))
      await cam.click(page.locator("[id^=method-]").first())
      await cam.still(id("rule-title"))
      await cam.type(id("rule-postal-codes"), "349*")
      await cam.click(button("save"), 1500)
    },
  },
  {
    id: "document",
    film: async ({ page, cam, menu, button, id, t, say }) => {
      await menu("/settings/shipping")
      await cam.click(button("create_document"))
      await cam.still()
      await cam.click(page.getByRole("menuitem", { name: t("packing_slip"), exact: true }), 1200)
      await cam.type(id("document-name"), say("Gift note", "Hediye notu"))
      await cam.click(page.getByRole("tab", { name: t("edit"), exact: true }))
      await cam.still(id("document-html"))
      await cam.click(page.getByRole("tab", { name: t("preview"), exact: true }), 1200)
      await cam.still()
      await cam.click(button("create"), 1500)
    },
  },
  {
    id: "tax",
    film: async ({ page, cam, menu, button, id }) => {
      await menu("/settings/tax")
      await cam.still(page.locator('a[href*="/settings/tax/"]').first())
      await cam.click(page.locator('a[href*="/settings/tax/"]').nth(1))
      await cam.type(id("tax-rate-percent"), "8")
      await cam.click(button("save"), 1500)
    },
  },
  {
    id: "checkout",
    film: async ({ cam, menu, button, id, t }) => {
      await menu("/settings/checkout-fields")
      await cam.still(id("checkout-field-phone"))
      await cam.choose(id("checkout-field-phone"), t("required"))
      await cam.click(button("save"), 1500)
    },
  },
  {
    id: "policy",
    film: async ({ page, cam, menu, button, t }) => {
      await menu("/settings/policies")
      await cam.still(page.locator('a[href$="/settings/policies/privacy"]').first())
      await cam.click(page.locator('a[href$="/settings/policies/privacy"]').first())
      await cam.click(page.getByRole("switch", { name: t("use_automated_policy") }))
      await cam.still(button("save"))
    },
  },
  {
    id: "notification",
    film: async ({ page, cam, menu, t }) => {
      await menu("/settings/notifications")
      await cam.click(page.locator('a[href$="/notifications/customer"]').first())
      await cam.click(page.locator('a[href*="/notifications/customer/"]').first(), 1200)
      await cam.still()
      await cam.click(page.getByRole("tab", { name: t("edit"), exact: true }), 1500)
    },
  },
  {
    id: "theme",
    film: async ({ page, cam, menu, button, id }) => {
      await menu("/settings/theme")
      await cam.click(page.locator('main a[href$="/settings/theme/colors"]').first())
      await cam.type(id("theme-setting-primaryColor"), "#7a4a2b")
      await cam.still(id("theme-setting-primaryColor"))
      await cam.click(button("save_draft"), 1500)
    },
  },
  {
    id: "pixel",
    film: async ({ page, cam, menu, button }) => {
      await menu("/settings/customer-events")
      await cam.click(page.locator('a[href$="/customer-events/google"]').first())
      await cam.type(page.locator("main fieldset input").last(), "G-ABC1234567")
      await cam.still()
      await cam.click(button("save"), 1500)
    },
  },
  {
    id: "app",
    film: async ({ page, cam, menu, button }) => {
      await menu("/settings/apps")
      await cam.still(button("upload_app"))
      const folder = join(import.meta.dirname, "../../../templates/packing-list")
      page.once("filechooser", (chooser) => chooser.setFiles(folder))
      await cam.click(button("upload_app"), 2500)
      await cam.still(button("apply"))
    },
  },
  {
    id: "app-in-shop",
    film: async ({ page, cam, menu, button, say, t }) => {
      await menu("/settings/apps")
      // the name of the folder is the key of the app
      const folder = join(mkdtempSync(join(tmpdir(), "openmers-docs-")), "delivery-note")
      cpSync(join(import.meta.dirname, "../../../templates/app"), folder, { recursive: true })
      page.once("filechooser", (chooser) => chooser.setFiles(folder))
      await cam.click(button("upload_app"), 2500)
      await cam.click(button("apply"), 800)
      await cam.click(page.getByRole("alertdialog").getByRole("button", { name: t("apply") }), 2500)
      const view = page.frameLocator("main iframe").frameLocator("iframe")
      await cam.click(page.locator('main a[href*="/admin/apps/"]').first(), 1500)
      const note = say(
        "Order before 2 pm and it ships today.",
        "14.00'e kadar verilen sipariş bugün kargoda.",
      )
      await cam.type(view.getByRole("textbox"), note)
      await cam.still(view.getByRole("button", { name: "Save" }))
      await cam.click(view.getByRole("button", { name: "Save" }), 800)
      await page.goto(
        new URL(`/products/${slug(say("Stoneware mug", "Seramik kupa"))}`, page.url()).href,
      )
      await page.locator("[data-app-part]").getByText(note).waitFor()
      await cam.still(page.locator("[data-app-part]").first())
    },
  },
  {
    id: "opensms",
    film: async ({ page, cam, menu, button, link, say, t }) => {
      await menu("/settings/apps")
      const folder = join(import.meta.dirname, "../../../templates/opensms")
      page.once("filechooser", (chooser) => chooser.setFiles(folder))
      await cam.click(button("upload_app"), 2500)
      await cam.click(button("apply"), 800)
      await cam.click(page.getByRole("alertdialog").getByRole("button", { name: t("apply") }), 2500)
      await cam.click(page.locator('main a[href*="/admin/apps/"]').first(), 1500)
      const view = page.frameLocator("main iframe").frameLocator("iframe")
      await cam.click(view.getByRole("button", { name: say("Enter the keys", "Anahtarları gir") }))
      for (const name of [
        say("İleti Merkezi: API key", "İleti Merkezi: API anahtarı"),
        "İleti Merkezi: hash",
      ]) {
        const field = page.getByLabel(name, { exact: true })
        await cam.type(field, "1a2b3c4d5e6f")
        await cam.click(
          page.locator("form", { has: field }).getByRole("button", { name: t("save_key") }),
          800,
        )
      }
      await cam.still(link("app_keys_back"))
      await cam.click(link("app_keys_back"), 1500)
      const start = view.getByRole("button", { name: say("Start sending", "Göndermeye başla") })
      await cam.still(start)
      await cam.click(start, 1200)
      await cam.type(view.getByRole("textbox"), "0555 111 22 33")
      await cam.click(view.getByRole("button", { name: say("Send", "Gönder"), exact: true }), 1200)
      await cam.still(view.getByRole("button", { name: say("Send", "Gönder"), exact: true }))
      // outside the film: what a campaign looks like
      await page.goto(new URL("/admin/campaigns/new", page.url()).href)
      await page.getByText(t("new_product"), { exact: true }).first().click()
      await page.getByRole("combobox", { name: t("wa_channel") }).click()
      await page.getByRole("option", { name: "SMS" }).click()
      await cam.still(page.getByText(/SMS (for each|sayılır)/))
    },
  },
  {
    id: "app-store",
    film: async ({ page, cam, menu, link, button }) => {
      await menu("/settings/apps")
      await cam.click(link("app_store"), 1500)
      await cam.still(page.locator("main ul button").first())
      await cam.click(button("add_named", { name: "Loyalty points" }), 2500)
      await cam.still(button("apply"))
    },
  },
  {
    id: "invite",
    film: async ({ page, cam, menu, link, button, id, t, say }) => {
      await menu("/settings/admins")
      await cam.still(link("invite_admin"))
      await cam.click(link("invite_admin"))
      await cam.type(id("invite-email"), say("sam@example.com", "ece@example.com"))
      await cam.type(id("invite-name"), say("Sam", "Ece"))
      await cam.click(button("add_assignment"))
      await cam.click(page.getByRole("combobox", { name: t("role") }), 500)
      await cam.click(page.getByRole("option", { name: "order-staff" }))
      await cam.still(button("send_invite"))
    },
  },
]
