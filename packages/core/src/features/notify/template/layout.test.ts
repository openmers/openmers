import { describe, expect, it } from "vitest"
import { wrapEmail } from "./layout"

describe("wrapEmail", () => {
  it("wraps the body, escapes the shop name and uses hex colours", () => {
    const html = wrapEmail("<p>Hi</p>", "A <b> & Co")
    expect(html).toContain("<p>Hi</p>")
    expect(html).toContain("A &lt;b&gt; &amp; Co")
    expect(html).toContain("background:#f7f7f7")
    expect(html).not.toContain("rgba")
  })

  it("adds the escaped store logo and address; an empty brand changes nothing", () => {
    const html = wrapEmail("<p>Hi</p>", "Shop", {
      address: "1 <b>Main</b> St\nLondon",
      logoUrl: 'https://cdn.test/l.png"x',
    })
    expect(html).toContain('<img src="https://cdn.test/l.png&quot;x" alt="Shop" height="48"')
    expect(html).toContain("1 &lt;b&gt;Main&lt;/b&gt; St<br>London</p>")
    expect(html).not.toContain("<b>")
    expect(wrapEmail("<p>Hi</p>", "Shop", { address: "", logoUrl: null })).toBe(
      wrapEmail("<p>Hi</p>", "Shop"),
    )
  })

  it("reads from right to left in Arabic", () => {
    const html = wrapEmail("<p>مرحبًا</p>", "Shop", undefined, "ar")
    expect(html).toContain('<html lang="ar" dir="rtl">')
    expect(html).toContain('<body dir="rtl"')
    expect(wrapEmail("<p>Hi</p>", "Shop")).toContain('<body dir="ltr"')
  })

  it("leaves a full document untouched", () => {
    const own = "<html><body>mine</body></html>"
    expect(wrapEmail(own, "Shop")).toBe(own)
  })
})
