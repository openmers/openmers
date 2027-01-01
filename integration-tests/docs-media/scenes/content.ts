import type { Scene } from "../scene"

/** Tasks of the pages about texts, menus and the assistant's notes. */
export const content: Scene[] = [
  {
    id: "blog",
    from: "/blog",
    film: async ({ page, cam, link, button, id, lang, say }) => {
      await cam.click(link("new_post"))
      await cam.type(id(`title-${lang}`), say("How to brew a moka pot", "Moka pot nasıl demlenir"))
      await cam.type(
        id(`excerpt-${lang}`),
        say("Five steps to a full cup.", "Beş adımda dolu bir fincan."),
      )
      await cam.click(page.locator("main [contenteditable=true]").first(), 300)
      await page.keyboard.type(say("Fill the pot with warm water.", "Hazneyi ılık suyla doldurun."))
      await cam.still()
      await cam.click(button("create"), 1500)
    },
  },
  {
    id: "blog-comments",
    from: "/blog/comments",
    film: async ({ page, cam, t }) => {
      const on = page.getByRole("switch", { name: t("enable_blog_comments") })
      await cam.click(on, 1000)
      await cam.still(on)
    },
  },
  {
    id: "menu",
    from: "/settings/menus",
    film: async ({ page, cam, link, button, id, say }) => {
      await cam.click(link("new_menu"))
      await cam.type(id("menu-handle"), "footer")
      await cam.type(id("menu-title"), say("Footer", "Alt menü"))
      await cam.still(id("menu-handle"))
      await cam.click(button("create"), 1000)
      await cam.click(button("add_item"))
      await cam.type(page.locator('[id^="label-"]').first(), say("All products", "Tüm ürünler"))
      await cam.type(page.locator('input[id^="target-"]').first(), "/products")
      await cam.still(page.locator('[id^="label-"]').first())
      await cam.click(button("save"), 1500)
    },
  },
  {
    id: "redirect",
    from: "/settings/redirects",
    film: async ({ cam, button, id }) => {
      await cam.type(id("fromPath"), "/old-shop/mug")
      await cam.type(id("toPath"), "/products/stoneware-mug")
      await cam.still(id("fromPath"))
      await cam.click(button("add_2"), 1500)
    },
  },
  {
    id: "content-type",
    from: "/content",
    film: async ({ page, cam, button, link, id, say, t }) => {
      await cam.click(button("new_content_type"))
      await cam.type(id("content-type-name"), say("Brewing guide", "Demleme rehberi"))
      await cam.click(
        page.getByRole("dialog").getByRole("button", { name: t("save"), exact: true }),
        1000,
      )
      await cam.still()
      await cam.click(button("new_field"))
      await cam.type(id("field-name"), say("Water temperature", "Su sıcaklığı"))
      await cam.still(id("field-name"))
      await cam.click(button("save"), 1500)
    },
  },
  {
    id: "memory",
    from: "/settings/agent-memory",
    film: async ({ page, cam, id, button, say, t }) => {
      await cam.click(
        page
          .locator("main")
          .getByRole("link", { name: t("add_rule") })
          .first(),
      )
      await cam.type(
        id("memory-content"),
        say("Never give more than 20% off.", "Yüzde 20'den fazla indirim yapma."),
      )
      await cam.still(id("memory-content"))
      await cam.click(button("save"), 1500)
    },
  },
  {
    id: "usage",
    from: "/settings/agent-usage",
    film: async ({ cam, id, button }) => {
      await cam.type(id("agent-daily-token-limit"), "500000")
      await cam.still(id("agent-daily-token-limit"))
      await cam.click(button("save"), 1500)
    },
  },
  {
    id: "agent",
    from: "/agents",
    film: async ({ page, cam, button, t }) => {
      await cam.click(button("browse_templates"), 900)
      await cam.still()
      await cam.click(page.getByRole("button", { name: t("add_2"), exact: true }).first(), 1500)
    },
  },
]
