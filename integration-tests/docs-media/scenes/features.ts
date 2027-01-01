import type { Scene } from "../scene"

/** Tasks of the Features pages that no other page shows. */
export const features: Scene[] = [
  {
    id: "channel-type",
    from: "/settings/channels",
    film: async ({ page, cam, button, id, t }) => {
      await cam.click(page.locator('main a[href*="/settings/channels/"], main tbody tr').first())
      await cam.choose(id("channel-type"), t("shoppers_and_companies"))
      await cam.still(id("channel-type"))
      await cam.click(button("save"), 1500)
    },
  },
  {
    id: "default-currency",
    from: "/settings/channels",
    film: async ({ page, cam, id }) => {
      await cam.click(page.locator('main a[href*="/settings/channels/"], main tbody tr').first())
      await cam.click(page.locator('main a[href$="/currency"]'))
      await cam.type(id("currency-rate"), "0.92")
      await page.waitForTimeout(1200)
      await cam.click(page.getByRole("switch").last())
    },
  },
  {
    id: "set",
    from: "/products",
    film: async ({ page, cam, say, t }) => {
      await cam.click(page.getByText(say("Stoneware mug", "Seramik kupa")).first())
      await cam.click(page.getByRole("button", { name: /^More actions for|için diğer işlemler$/ }))
      await cam.click(page.getByRole("menuitem", { name: t("set_contents") }))
      const tool = page.getByRole("region", { name: t("set_contents") })
      await cam.type(tool.locator("input").last(), say("blend", "harman"))
      await cam.click(page.getByRole("option", { name: /blend|harman/ }).first(), 700)
      await cam.still(tool.locator("input[type=number]").first())
      await cam.click(tool.getByRole("button", { name: say("Save", "Kaydet") }), 1500)
    },
  },
  {
    id: "seo",
    from: "/products",
    film: async ({ page, cam, button, id, lang, say }) => {
      await cam.click(page.getByText(say("Stoneware mug", "Seramik kupa")).first())
      await cam.click(button("edit_search_listing"))
      await cam.type(
        id(`seoTitle-${lang}`),
        say("Stoneware mug, 350 ml, dishwasher safe", "Seramik kupa, 350 ml, makinede yıkanır"),
      )
      await cam.still(id(`seoTitle-${lang}`))
      await cam.click(button("save"), 1500)
    },
  },
]
