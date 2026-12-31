import type { Scene } from "../scene"
import { FAKE_BOT_KEY } from "../telegramServer"
import { FAKE_KEYS } from "../whatsappServer"

/** Tasks of the pages about orders, customers and marketing. */
export const sales: Scene[] = [
  {
    id: "order",
    film: async ({ page, cam, menu, button, id, say }) => {
      await menu("/orders")
      await cam.still()
      await cam.click(page.getByText(say("Emma Weber", "Elif Aydın")).first())
      await cam.click(button("create_shipment"))
      await cam.type(id("carrier"), say("DHL", "Yurtiçi Kargo"))
      await cam.type(id("tracking"), "4590 1287 33")
      await cam.still(id("tracking"))
      await cam.click(button("create"), 1500)
    },
  },
  {
    id: "draft-order",
    film: async ({ page, cam, menu, link, button, id, t, say }) => {
      await menu("/orders")
      await menu("/orders/drafts")
      await cam.click(link("new_draft_order"))
      await cam.type(id("draft-email"), say("lena@example.com", "selin@example.com"))
      await cam.type(page.getByPlaceholder(t("search_variant_by_name_or_sku")), say("mug", "kupa"))
      await cam.settle()
      await cam.click(page.getByText(say("Stoneware mug", "Seramik kupa")).first())
      await cam.still()
      await cam.click(button("save_draft"), 1500)
    },
  },
  {
    id: "customer",
    film: async ({ cam, menu, button, id, say }) => {
      await menu("/customers")
      await cam.click(button("new_customer"))
      await cam.type(id("new-customer-email"), say("lena@example.com", "selin@example.com"))
      await cam.type(id("new-customer-firstName"), say("Lena", "Selin"))
      await cam.type(id("new-customer-lastName"), say("Vogel", "Arslan"))
      await cam.still(button("create_customer"))
      await cam.click(button("create_customer"), 1500)
    },
  },
  {
    id: "company",
    film: async ({ cam, menu, button, id, say }) => {
      await menu("/customers")
      await menu("/companies")
      await cam.click(button("new_company"))
      await cam.type(id("company-name"), say("Harbor Café GmbH", "Liman Kafe Ltd. Şti."))
      await cam.type(id("company-payment-terms"), "30")
      await cam.still(id("company-payment-terms"))
      await cam.click(button("create_company"), 1500)
    },
  },
  {
    id: "promotion",
    film: async ({ page, cam, menu, link, button, id, t, say }) => {
      await menu("/promotions")
      await cam.click(link("new_promotion"))
      await cam.still()
      await cam.click(page.getByRole("link", { name: t("amount_off_order") }).first())
      await cam.type(id("couponCode"), say("WELCOME10", "HOSGELDIN10"))
      await cam.type(page.getByLabel(t("percent"), { exact: true }), "10")
      await cam.still(id("couponCode"))
      await cam.click(button("create"), 1500)
    },
  },
  {
    id: "launch",
    film: async ({ page, cam, menu, button, link, id, t, say }) => {
      const date = async (field: string, value: string) => {
        await cam.click(id(field), 120)
        await id(field).fill(value)
      }
      await menu("/promotions")
      await menu("/launches")
      await cam.still(link("launch_start_temporary"))
      await cam.click(link("launch_start_temporary"))
      await cam.type(id("launch-name"), say("Winter sale", "Kış kampanyası"))
      await date("launch-startsAt", "2027-01-09T09:00")
      await date("launch-endsAt", "2027-01-16T23:59")
      await cam.click(
        page.getByRole("checkbox", { name: say("Winter 15% off", "Kış indirimi %15") }),
      )
      await cam.still()
      await cam.type(page.getByLabel(t("primary_color"), { exact: true }), "#1d4ed8")
      await cam.click(button("save_draft"), 1200)
      await cam.click(button("schedule_launch"))
      const ask = page.getByRole("alertdialog")
      await cam.still(ask)
      await cam.click(ask.getByRole("button", { name: t("schedule_launch"), exact: true }), 1500)
    },
  },
  {
    id: "banner",
    film: async ({ page, cam, menu, button, link, t }) => {
      const shop = page.frameLocator("iframe").first()
      await menu("/offers")
      await menu("/offers/banner")
      await cam.click(link("offers_new"), 1200)
      await cam.still()
      await cam.click(page.getByRole("button", { name: /^(New Year|Yılbaşı)$/ }), 2500)
      await shop.locator("[data-banner]").waitFor()
      await cam.still()
      await cam.click(button("offers_pick"))
      await cam.click(shop.locator('[data-offer-part="text"]'), 1200)
      await cam.still()
      await cam.click(button("side_close"), 1200)
      await cam.click(button("offers_publish"))
      const ask = page.getByRole("alertdialog")
      await cam.click(ask.getByRole("button", { name: t("offers_publish"), exact: true }), 1500)
      await cam.still()
    },
  },
  {
    id: "side-cart",
    film: async ({ page, cam, menu, button, link, t }) => {
      const shop = page.frameLocator("iframe").first()
      await menu("/offers")
      await menu("/offers/cart")
      await cam.click(link("offers_new"), 1200)
      await cam.still()
      await cam.click(page.getByRole("button", { name: /^(Elegant|Zarif)$/ }), 2500)
      await shop.locator("[data-cart-drawer]").waitFor()
      await cam.still()
      await cam.still(page.getByLabel(t("offers_reward_at_items")).first())
      await cam.click(button("offers_publish"))
      const ask = page.getByRole("alertdialog")
      await cam.click(ask.getByRole("button", { name: t("offers_publish"), exact: true }), 1500)
      await cam.still()
    },
  },
  {
    id: "tracking",
    film: async ({ cam, menu, link, button, page, t, say }) => {
      await menu("/promotions")
      await menu("/marketing")
      await cam.click(link("new_marketing_campaign"))
      await cam.type(
        page.getByLabel(t("name"), { exact: true }),
        say("Winter sale", "Kış indirimi"),
      )
      await cam.type(page.getByLabel(t("shared_on")), "instagram")
      await cam.still(page.getByLabel(t("shared_on")))
      await cam.click(button("save"), 1500)
      await cam.still(button("download_qr_code"))
    },
  },
  {
    id: "campaign",
    film: async ({ page, cam, menu, button, link, t, say }) => {
      const field = (key: string) => page.getByLabel(t(key), { exact: true })
      await menu("/promotions")
      await menu("/campaigns")
      await cam.click(link("new_campaign"))
      await cam.still()
      await cam.click(page.getByText(t("new_product"), { exact: true }).first())
      await cam.type(field("name"), say("New harvest", "Yeni hasat"))
      await cam.type(field("subject"), say("The new harvest is here", "Yeni hasat geldi"))
      await cam.still(field("subject"))
      await cam.click(button("save"), 1500)
      await cam.still(button("send"))
    },
  },
  {
    id: "whatsapp",
    from: "/settings/whatsapp",
    film: async ({ page, cam, button, id, t }) => {
      for (const [name, value] of Object.entries(FAKE_KEYS))
        await cam.type(id(`whatsapp-${name}`), value)
      await cam.click(button("wa_connect"), 1500)
      await page.getByText(t("wa_on"), { exact: true }).waitFor()
      await cam.still(button("wa_disconnect"))
    },
  },
  {
    id: "telegram",
    from: "/settings/telegram",
    film: async ({ page, cam, button, id, t }) => {
      await cam.still(id("telegram-token"))
      await cam.type(id("telegram-token"), FAKE_BOT_KEY)
      await cam.click(button("tg_continue"), 1500)
      await page.getByText(t("wa_on"), { exact: true }).waitFor()
      await cam.still(page.getByText(t("tg_be_owner"), { exact: true }).first())
      await cam.still(page.getByRole("textbox", { name: t("tg_text"), exact: true }))
      await page.getByText(t("tg_note_who"), { exact: true }).scrollIntoViewIfNeeded()
      await cam.still(page.getByText(t("tg_pic_change"), { exact: true }))
    },
  },
  {
    id: "message-template",
    from: "/message-templates",
    film: async ({ page, cam, button, link, t, say }) => {
      await cam.click(link("tpl_new"))
      await cam.click(page.getByText(t("customer_favourites"), { exact: true }).first())
      await cam.type(
        page.getByLabel(t("name"), { exact: true }),
        say("Monthly favourites", "Ayın sevilenleri"),
      )
      await cam.still(button("save"))
      await cam.click(button("save"), 1500)
    },
  },
  {
    id: "return",
    film: async ({ cam, menu, button, id }) => {
      await menu("/settings/returns")
      await cam.type(id("return-window"), "30")
      await cam.still(id("return-window"))
      await cam.click(button("save"), 1500)
    },
  },
  {
    id: "reports",
    from: "/reports",
    film: async ({ page, cam, t }) => {
      await cam.choose(page.getByRole("combobox").first(), t("last_30_days"))
      await cam.still()
    },
  },
  {
    id: "page",
    film: async ({ page, cam, menu, link, button, id, lang, say }) => {
      await menu("/pages")
      await cam.click(link("new_page"))
      await cam.type(id(`title-${lang}`), say("About us", "Hakkımızda"))
      const text = say("We roast in small batches.", "Kahveyi küçük partilerde kavuruyoruz.")
      await cam.type(page.locator("[contenteditable=true]").first(), text)
      await cam.still(button("create"))
      await cam.click(button("create"), 1500)
    },
  },
]
