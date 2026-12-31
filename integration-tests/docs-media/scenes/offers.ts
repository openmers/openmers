import type { Scene } from "../scene"

/** Tasks of the pages about sales tools. */
export const offers: Scene[] = [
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
    id: "bundle",
    film: async ({ page, cam, menu, button, link, t }) => {
      const shop = page.frameLocator("iframe").first()
      await menu("/offers")
      await menu("/offers/bundle")
      await cam.click(link("offers_new"), 1200)
      await cam.still()
      await cam.click(
        page.getByRole("button", { name: /^(Buy more, pay less|Çok al, az öde)$/ }),
        2500,
      )
      await shop.locator("[data-offer-form]").waitFor()
      await cam.still()
      await cam.still(page.getByLabel(t("percentage")).first())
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
]
