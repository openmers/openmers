import type { Scene } from "../scene"

/** Tasks of the pages about running the shop that have a page of their own. */
export const shop: Scene[] = [
  {
    id: "home",
    film: async ({ page, cam, button }) => {
      await cam.still()
      await cam.click(button("search"), 900)
      await cam.still()
      await page.keyboard.press("Escape")
      await cam.click(button("user_menu"), 900)
      await cam.still()
    },
  },
  {
    id: "saved-view",
    from: "/orders",
    film: async ({ page, cam, button, say }) => {
      await cam.click(button("view"), 700)
      await cam.type(
        page.getByRole("dialog").locator("input").last(),
        say("To pack", "Paketlenecek"),
      )
      await cam.still(page.getByRole("dialog"))
      await cam.click(page.getByRole("dialog").getByRole("button").last(), 1200)
    },
  },
  {
    id: "variants",
    from: "/products",
    film: async ({ page, cam, button, say }) => {
      await cam.click(page.getByText(say("Stoneware mug", "Seramik kupa")).first())
      await cam.click(button("edit_options"))
      await cam.click(
        page.getByRole("dialog").getByRole("button", { name: say("Add option", "Seçenek ekle") }),
      )
      const fields = page.getByRole("dialog").locator("input:not([type=checkbox])")
      await cam.type(fields.nth(0), say("Color", "Renk"))
      await cam.type(fields.nth(1), say("White, Green, Blue", "Beyaz, Yeşil, Mavi"))
      await cam.still(page.getByRole("dialog"))
      await cam.click(button("save_options"), 1500)
      await cam.still()
    },
  },
  {
    id: "quantity-price",
    from: "/products",
    film: async ({ page, cam, button, say, t }) => {
      await cam.click(page.getByText(say("Stoneware mug", "Seramik kupa")).first())
      await cam.click(page.locator('main a[href*="/variants/"]').first())
      await cam.click(button("add_quantity_price"))
      await cam.type(page.locator('input[id^="tier-"]').last(), "10")
      await cam.type(page.getByLabel(t("price_each_in_row", { row: "1" })), say("16.50", "399"))
      await cam.still(button("save_quantity_prices"))
      await cam.click(button("save_quantity_prices"), 1500)
    },
  },
  {
    id: "personalization",
    from: "/products",
    film: async ({ page, cam, button, id, say, t }) => {
      await cam.click(page.getByText(say("Stoneware mug", "Seramik kupa")).first())
      await cam.click(id("personalization-enabled"))
      if ((await page.getByLabel(t("label"), { exact: true }).count()) === 0) {
        await cam.click(button("add_field"))
      }
      await cam.type(
        page.locator('input[id$="-label"]').last(),
        say("Name on the mug", "Kupadaki isim"),
      )
      await cam.still(page.locator('input[id$="-label"]').last())
      await cam.click(button("save"), 1500)
    },
  },
  {
    id: "facet",
    from: "/settings/facets",
    film: async ({ page, cam, button, link, id, lang, say }) => {
      await cam.click(link("new_facet"))
      await cam.type(id("code"), "material")
      await cam.type(id(`name-${lang}`), say("Material", "Malzeme"))
      await cam.still(id("code"))
      await cam.click(button("create"), 1000)
      await cam.click(page.locator('main a[href$="/new-value"]').first())
      await cam.type(id("value-code"), "ceramic")
      await cam.type(id(`value-name-${lang}`), say("Ceramic", "Seramik"))
      await cam.still(id("value-code"))
      await cam.click(button("create"), 1500)
    },
  },
  {
    id: "stock-count",
    from: "/stock",
    film: async ({ page, cam }) => {
      await cam.click(page.locator('main a[href$="/stock/count"]').first())
      const rows = page.locator("main tbody input")
      await cam.type(rows.nth(0), "46")
      await cam.type(rows.nth(1), "22")
      await cam.still(rows.nth(0))
      await cam.click(page.locator("main button[type=submit], main button").last(), 1500)
    },
  },
  {
    id: "purchase-order",
    from: "/stock/suppliers",
    film: async ({ page, cam, menu, button, id, say, t }) => {
      await cam.click(button("new_supplier"))
      await cam.type(id("supplier-name"), say("Hill Roasters", "Tepe Kavurma"))
      await cam.type(id("supplier-email"), "orders@example.com")
      await cam.still(id("supplier-name"))
      await cam.click(button("save"), 1000)
      await menu("/stock/purchases")
      await cam.click(page.locator('main a[href*="/stock/orders/new"]').first())
      await cam.choose(id("stock-order-supplier"), say("Hill Roasters", "Tepe Kavurma"))
      await cam.type(
        page.locator("main input[type=search], main input[placeholder]").first(),
        say("mug", "kupa"),
      )
      await cam.still()
      await cam.click(page.getByRole("option", { name: /MUG|KUPA/ }).first(), 700)
      await cam.click(button("save_draft"), 1200)
      await cam.click(button("mark_as_ordered"), 700)
      await cam.click(
        page.getByRole("alertdialog").getByRole("button", { name: t("mark_as_ordered") }),
        1500,
      )
      await cam.still()
    },
  },
  {
    id: "customer-group",
    from: "/customers/groups",
    film: async ({ cam, button, id, say }) => {
      await cam.type(id("group-name"), say("Cafés", "Kafeler"))
      await cam.click(id("group-commerce"))
      await cam.still(id("group-commerce"))
      await cam.click(button("create_group"), 1500)
    },
  },
  {
    id: "smart-group",
    from: "/customers/groups",
    film: async ({ cam, button, id, say }) => {
      await cam.click(button("new_smart_group"))
      await cam.click(button("start_bought_once"))
      await cam.still()
      await cam.click(button("preview"), 1500)
      await cam.type(id("smart-group-name"), say("One order so far", "Tek siparişi olanlar"))
      await cam.click(button("save"), 1500)
    },
  },
  {
    id: "abandoned-cart",
    from: "/automations/new",
    film: async ({ page, cam, button, id, say }) => {
      await cam.still()
      await cam.click(
        page.getByText(say("Recover abandoned carts", "Terk edilen sepeti geri kazan")),
      )
      await cam.still()
      await cam.click(button("aut_use_template"), 1500)
      const subject = say("You left something in your cart", "Sepetinizde ürün kaldı")
      await cam.click(page.getByRole("link", { name: subject }).first())
      await cam.still(id("message-wait"))
      await page.goBack()
      await cam.click(button("aut_turn_on"), 1500)
      await cam.still()
    },
  },
  {
    id: "automation",
    from: "/automations/new",
    film: async ({ page, cam, button, say, t }) => {
      await cam.click(
        page.getByText(say("Thank customers after they order", "Siparişten sonra teşekkür et")),
      )
      await cam.click(button("aut_use_template"), 1500)
      await cam.still()
      const subject = say("Thank you for your order", "Siparişiniz için teşekkürler")
      await cam.click(page.getByRole("link", { name: subject }).first())
      await cam.click(button("block_add"), 700)
      await cam.still(page.getByRole("menu"))
      await cam.click(page.getByRole("menuitem", { name: t("block_products"), exact: true }))
      await cam.still(button("block_add"))
      await cam.click(button("save"), 1500)
    },
  },
]
