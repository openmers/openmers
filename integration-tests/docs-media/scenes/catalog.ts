import type { Scene } from "../scene"

/** Tasks of the pages about products, stock and prices. */
export const catalog: Scene[] = [
  {
    id: "product",
    film: async ({ page, cam, menu, link, button, id, lang, say, t }) => {
      await menu("/products")
      await cam.still(link("new_product"))
      await cam.click(link("new_product"))
      await cam.type(id(`name-${lang}`), say("Filter papers, 100 pcs", "Filtre kâğıdı, 100 adet"))
      const numbers = page.getByRole("region", { name: t("variants") }).locator("input")
      await cam.type(numbers.nth(0), say("4.90", "145"))
      await cam.type(numbers.nth(1), "60")
      await cam.still(numbers.nth(0))
      await cam.click(button("create"), 1500)
    },
  },
  {
    id: "collection",
    film: async ({ cam, menu, link, button, id, lang, say }) => {
      await menu("/products")
      await menu("/collections")
      await cam.click(link("new_collection"))
      await cam.type(id(`name-${lang}`), say("Coffee beans", "Çekirdek kahveler"))
      await cam.still(button("create"))
      await cam.click(button("create"), 1500)
    },
  },
  {
    id: "stock",
    film: async ({ page, cam, menu, button, id, say }) => {
      await menu("/products")
      await menu("/stock")
      await cam.still()
      await cam.click(page.getByText(say("Travel mug", "Termos kupa")).first())
      await cam.type(id("stock-delta"), "20")
      await cam.still(id("stock-delta"))
      await cam.click(button("adjust_stock"), 1500)
    },
  },
  {
    id: "price-list",
    film: async ({ page, cam, menu, link, button, id, say, t }) => {
      await menu("/settings/prices")
      await cam.still(link("create_price_list"))
      await cam.click(link("create_price_list"))
      await cam.type(id("price-list-name"), say("United States", "Avrupa"))
      await cam.choose(id("price-list-currency"), say("US Dollar", "Euro"))
      await cam.type(id("rule-percent"), "5")
      await cam.type(id("rule-ending"), "99")
      await cam.still(id("rule-percent"))
      await cam.click(button("create_price_list"), 1500)
      await cam.type(
        page.getByLabel(t("price_for", { name: say("Moka pot", "Moka pot") })),
        say("39", "20"),
      )
      await cam.still(button("save_prices"))
      await cam.click(button("save_prices"), 1500)
    },
  },
  {
    id: "custom-field",
    film: async ({ page, cam, menu, button, id, say, t }) => {
      await menu("/settings/custom-fields")
      await cam.click(page.locator('a[href$="/custom-fields/product"]').first())
      await cam.click(button("new_field"))
      await cam.type(id("field-name"), say("Roast level", "Kavurma derecesi"))
      await cam.click(id("field-type"))
      await cam.click(page.getByRole("option", { name: t("choice_list") }).first())
      for (const [index, choice] of say("Light,Medium,Dark", "Açık,Orta,Koyu")
        .split(",")
        .entries()) {
        if (index > 0) await cam.click(button("add_choice"))
        await cam.type(id(`field-choice-${index}`), choice)
      }
      await cam.still(id("field-choice-2"))
      await cam.click(button("save"), 1500)
    },
  },
  {
    id: "media",
    film: async ({ page, cam, menu, say }) => {
      await menu("/media")
      await cam.still()
      const search = page.locator("main input").first()
      await cam.type(search, say("mug", "kupa"))
      await cam.settle()
      await cam.begin()
    },
  },
  {
    id: "gift-card",
    film: async ({ cam, menu, button, id, say }) => {
      await menu("/products")
      await menu("/gift-cards")
      await cam.click(button("create_gift_card"))
      await cam.type(id("gift-card-amount"), say("50", "1000"))
      await cam.type(id("gift-card-note"), say("Prize draw", "Çekiliş hediyesi"))
      await cam.still(id("gift-card-amount"))
    },
  },
  {
    id: "reviews",
    film: async ({ page, cam, menu, button }) => {
      await menu("/products")
      await menu("/reviews")
      await cam.click(page.getByRole("switch").first())
      await cam.still(page.getByRole("switch").first())
      await cam.click(button("save"), 1500)
    },
  },
]
