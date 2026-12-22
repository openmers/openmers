import { expect, it } from "vitest"
import { knownCarrierPage } from "./carriers"
import { trackingUrl } from "./tracking"

it("knows a carrier however its name is typed", () => {
  for (const name of ["Yurtiçi Kargo", "YURTİÇİ KARGO", "yurtici", "YURTIÇI"]) {
    expect(trackingUrl(knownCarrierPage(name), "12 3")).toBe(
      "https://www.yurticikargo.com/tr/online-servisler/gonderi-sorgula?code=12%203",
    )
  }
  expect(knownCarrierPage("MNG Kargo")).toBe(knownCarrierPage("DHL eCommerce"))
  expect(knownCarrierPage("DHL")).not.toBe(knownCarrierPage("DHL eCommerce"))
  expect(knownCarrierPage("Sürat")).toContain("suratkargo")
})

it("does not guess for other names", () => {
  for (const name of ["", "Kargo", "Our own courier", "Paras", "Groups"]) {
    expect(knownCarrierPage(name)).toBeNull()
  }
})
