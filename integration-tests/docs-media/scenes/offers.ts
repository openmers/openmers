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
      await cam.click(page.getByRole("button", { name: /: (New Year|Yılbaşı)$/ }), 2500)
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
        page.getByRole("button", { name: /: (Buy more, pay less|Çok al, az öde)$/ }),
        2500,
      )
      await shop.locator("[data-offer-form]").waitFor()
      await cam.still()
      await cam.click(page.getByRole("button", { name: `${t("offers_choice")} 2` }).first())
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
      await cam.click(page.getByRole("button", { name: /: (Elegant|Zarif)$/ }), 2500)
      await shop.locator("[data-cart-drawer]").waitFor()
      await cam.still()
      await cam.click(button("offers_rewards"))
      await cam.still(page.getByLabel(t("offers_reward_at_items")).first())
      await cam.click(button("offers_publish"))
      const ask = page.getByRole("alertdialog")
      await cam.click(ask.getByRole("button", { name: t("offers_publish"), exact: true }), 1500)
      await cam.still()
    },
  },
  {
    id: "extras",
    film: async ({ page, cam, menu, button, link, t, say }) => {
      const shop = page.frameLocator("iframe").first()
      const product = page.getByRole("combobox", { name: t("offers_product"), exact: true })
      const pick = (name: string) => page.getByRole("option", { name }).first()
      await menu("/offers")
      await menu("/offers/upsell")
      await cam.click(link("offers_new"), 1200)
      await cam.still()
      await cam.click(
        page.getByRole("button", { name: /: (Goes well with it|Yanına yakışır)$/ }),
        2500,
      )
      const add = button("offers_add_product")
      for (const name of [say("mug", "kupa"), say("Moka pot", "Moka pot")]) {
        await cam.click(add)
        await cam.type(product.last(), name)
        await cam.settle()
        await cam.click(pick(name === "Moka pot" ? name : say("Stoneware mug", "Seramik kupa")))
      }
      await cam.still(product.last())
      await cam.click(button("save"), 2500)
      await shop.locator("[data-extras]").waitFor()
      await cam.still(button("offers_pick"))
      await cam.click(button("offers_publish"))
      const ask = page.getByRole("alertdialog")
      await cam.click(ask.getByRole("button", { name: t("offers_publish"), exact: true }), 1500)
      await cam.still()
    },
  },
  {
    id: "gift",
    film: async ({ page, cam, menu, button, link, t, say }) => {
      const shop = page.frameLocator("iframe").first()
      const given = page.getByRole("combobox", { name: t("offers_product"), exact: true })
      await menu("/offers")
      await menu("/offers/gift")
      await cam.click(link("offers_new"), 1200)
      await cam.still()
      await cam.click(
        page.getByRole("button", { name: /: (Gift from three items|Üç ürüne hediye)$/ }),
        2500,
      )
      await cam.type(given, say("mug", "kupa"))
      await cam.settle()
      await cam.click(
        page.getByRole("option", { name: say("Stoneware mug", "Seramik kupa") }).first(),
      )
      await cam.still(given)
      await cam.click(button("visibility"))
      await cam.click(button("save"), 2500)
      await shop.locator("[data-offer-gift]").waitFor()
      await cam.still(button("offers_pick"))
      await cam.click(button("offers_publish"))
      const ask = page.getByRole("alertdialog")
      await cam.click(ask.getByRole("button", { name: t("offers_publish"), exact: true }), 1500)
      await cam.still()
    },
  },
  {
    id: "popup",
    film: async ({ page, cam, menu, button, link, t }) => {
      const shop = page.frameLocator(`iframe[title="${t("store_preview")}"]`)
      await menu("/offers")
      await menu("/offers/popup")
      await cam.click(link("offers_new"), 1200)
      await cam.still()
      await cam.click(page.getByRole("button", { name: /: (Wheel of fortune|Çarkıfelek)$/ }), 2500)
      const flow = page.getByRole("list", { name: t("offers_flow") })
      await flow.getByRole("button").first().waitFor()
      await page.waitForTimeout(2500)
      await cam.still()
      await cam.click(flow.getByRole("button", { name: t("offers_success") }), 2500)
      await shop.locator('[data-panel="success"]').waitFor()
      await cam.still()
      await cam.click(button("offers_publish"))
      const ask = page.getByRole("alertdialog")
      await cam.click(ask.getByRole("button", { name: t("offers_publish"), exact: true }), 1500)
      await cam.still()
    },
  },
  {
    id: "after-order",
    film: async ({ page, cam, menu, button, link, t, say }) => {
      const shop = page.frameLocator(`iframe[title="${t("store_preview")}"]`).first()
      const flow = page.getByRole("list", { name: t("offers_flow") })
      const product = page.getByRole("combobox", { name: t("offers_product"), exact: true })
      const pick = async (typed: string, name: string) => {
        await cam.type(product, typed)
        await cam.settle()
        await cam.click(page.getByRole("option", { name }).first())
      }
      await menu("/offers")
      await menu("/offers/after")
      await cam.click(link("offers_new"), 1200)
      await cam.still()
      await cam.click(
        page.getByRole("button", { name: /: (If not, a cheaper one|Hayır diyene daha uygunu)$/ }),
        2500,
      )
      await cam.click(flow.getByRole("button").first(), 1500)
      await pick("Moka", "Moka pot")
      await cam.click(flow.getByRole("button").nth(1), 1500)
      await pick(say("mug", "kupa"), say("Stoneware mug", "Seramik kupa"))
      await shop.locator("[data-after]").waitFor()
      await page.waitForTimeout(1500)
      await cam.still(product)
      await cam.click(button("save"), 1500)
      await cam.click(button("offers_flow_back"), 3000)
      await cam.still(flow)
      await cam.click(button("offers_publish"))
      const ask = page.getByRole("alertdialog")
      await cam.click(ask.getByRole("button", { name: t("offers_publish"), exact: true }), 1500)
      await cam.still()
    },
  },
]
