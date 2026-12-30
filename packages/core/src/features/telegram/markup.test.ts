import { expect, it } from "vitest"
import { telegramMarkup } from "./markup"
import { defaultTemplate } from "./template"

it("keeps what Telegram takes of a text and drops the rest", () => {
  expect(
    telegramMarkup(
      "<h2>New</h2><p></p><p>a <strong>b <em>c</em></strong>&nbsp;d</p><ul><li>one</li><li><p>two</p></li></ul>" +
        '<p><a href="https://x.example/?a=1&b=2">x</a><a href="/c">y</a><script>z</script></p>',
    ),
  ).toBe(
    '<b>New</b>\n\na <b>b </b><b><i>c</i></b> d\n• one\n• two\n<a href="https://x.example/?a=1&amp;b=2">x</a>yz',
  )
})

it("closes what was left open and escapes signs that are no tags", () => {
  expect(telegramMarkup("<b>1 < 2 & 3\n<i>4")).toBe(
    "<b>1 </b><b>&lt;</b><b> 2 &amp; 3</b>\n<b><i>4</i></b>",
  )
})

it.each(["en", "tr", "ar"] as const)("leaves its own text as it is: %s", (locale) => {
  const text = defaultTemplate(locale)
  expect(telegramMarkup(text)).toBe(text)
  const paragraphs = text.split("\n").map((line) => `<p>${line}</p>`)
  expect(telegramMarkup(paragraphs.join(""))).toBe(text)
})
