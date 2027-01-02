import type { Scene } from "../scene"

/** Tasks of the settings pages that have a page of their own. */
export const setup: Scene[] = [
  {
    id: "store-details",
    from: "/settings/store",
    film: async ({ page, cam, button, id, say }) => {
      await cam.still()
      await cam.click(page.locator('main a[href$="/settings/store/company"]').first())
      await cam.type(id("store-legalName"), say("North Coffee GmbH", "Kuzey Kahve Ltd. Şti."))
      await cam.still(id("store-legalName"))
      await cam.click(button("save"), 1500)
    },
  },
  {
    id: "store-closed",
    from: "/settings/store",
    film: async ({ page, cam, button, id, say }) => {
      await cam.click(page.locator('main a[href$="/settings/store/access"]').first())
      await cam.click(id("store-closed"))
      await cam.type(id("store-closed-message"), say("We open on Monday.", "Pazartesi açılıyoruz."))
      await cam.still(id("store-closed-message"))
      await cam.click(button("save"), 1500)
    },
  },
  {
    id: "delivery-dates",
    from: "/settings/shipping/estimates",
    film: async ({ page, cam, button, id }) => {
      await cam.click(page.locator("main").getByRole("switch").first())
      await cam.type(id("cutoff-hour"), "14")
      await cam.type(page.locator('input[id^="min-"]').first(), "1")
      await cam.type(page.locator('input[id^="max-"]').first(), "3")
      await cam.still(page.locator('input[id^="min-"]').first())
      await cam.click(button("save"), 1500)
    },
  },
  {
    id: "translation",
    from: "/settings/languages",
    film: async ({ page, cam, button, link, say }) => {
      await cam.click(button("add_language"))
      const name = say("French", "İngilizce")
      await cam.type(page.locator("[role=dialog] input, [cmdk-input]").first(), name)
      await cam.click(page.getByText(name, { exact: true }).last(), 1200)
      await cam.click(link("translate"), 1200)
      await cam.type(page.locator("main tbody input").first(), say("Produits", "Products"))
      await cam.still(page.locator("main tbody input").first())
      await cam.click(button("save"), 1500)
    },
  },
  {
    id: "role",
    from: "/settings/roles",
    film: async ({ cam, link, button, id, t }) => {
      await cam.click(link("new_role"))
      await cam.choose(id("preset"), t("customer_support"))
      await cam.still(id("preset"))
      await cam.click(button("create"), 1500)
    },
  },
  {
    id: "api-key",
    from: "/settings/api-keys",
    film: async ({ page, cam, id, say }) => {
      await cam.click(page.locator('main a[href$="/api-keys/new"]').first())
      await cam.type(id("api-key-name"), say("Stock sync", "Stok eşitleme"))
      await cam.still(id("api-key-name"))
    },
  },
  {
    id: "favourites",
    from: "/settings/wishlist",
    film: async ({ page, cam }) => {
      await cam.click(page.locator("main").getByRole("switch").first())
      await cam.still(page.locator("main").getByRole("switch").first())
    },
  },
  {
    id: "back-in-stock",
    from: "/settings/back-in-stock",
    film: async ({ page, cam }) => {
      await cam.click(page.locator("main").getByRole("switch").first())
      await cam.still()
    },
  },
  {
    id: "system",
    from: "/settings/system",
    film: async ({ page, cam, t }) => {
      await cam.still()
      await cam.click(page.locator('main a[href$="/settings/outbox"]').first(), 900)
      await cam.click(page.getByRole("tab", { name: t("pending") }).first(), 1200)
      await cam.still()
    },
  },
  {
    id: "audit",
    from: "/settings/audit",
    film: async ({ cam }) => {
      await cam.still()
    },
  },
  {
    id: "notification",
    film: async ({ page, cam, menu, button, say }) => {
      await menu("/settings/notifications")
      await cam.click(page.locator('a[href$="/notifications/customer"]').first())
      await cam.click(page.locator('a[href*="/notifications/customer/"]').first(), 1200)
      const words = page.locator("main form textarea").nth(1)
      await cam.type(
        words,
        say(
          "Thank you! We pack your order today.",
          "Teşekkürler! Siparişinizi bugün paketliyoruz.",
        ),
      )
      await cam.settle()
      await cam.still(words)
      await cam.click(button("save"), 1500)
    },
  },
]
