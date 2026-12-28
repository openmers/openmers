import { describe, expect, it } from "vitest"
import { type CheckoutApp, checkoutFormFields, readCheckoutAnswers } from "./checkout"
import { parseManifest } from "./manifest"

const manifest = (checkout: object) =>
  parseManifest(
    JSON.stringify({ name: "Invoice", functions: { check: { file: "check.js" } }, checkout }),
    ["check.js"],
  )

const checkout = manifest({
  fields: [
    { key: "kind", label: "Kind", type: "choice", options: [{ value: "firm", label: "Firm" }] },
    { key: "idNo", label: { en: "ID number", tr: "TC kimlik no" }, required: true },
  ],
  rule: "check",
}).checkout
const apps: CheckoutApp[] = [
  { key: "invoice", fields: checkout?.fields ?? [], rule: "check", passOnFailure: false },
]
const read = (sent: Record<string, string>) => readCheckoutAnswers(apps, sent, ["tr"])

describe("what an app adds to the checkout", () => {
  it.each([
    ["a rule without its function", { rule: "nope" }, /no function nope/],
    ["a choice without options", { fields: [{ key: "a", label: "A", type: "choice" }] }, /options/],
    [
      "one key twice",
      {
        fields: [
          { key: "a", label: "A" },
          { key: "a", label: "B" },
        ],
      },
      /same key/,
    ],
  ])("refuses %s", (_name, value, message) => {
    expect(() => manifest(value)).toThrow(message)
  })

  it("shows labels in the buyer's language, else in the shop's", () => {
    const labels = (langs: string[]) => checkoutFormFields(apps, langs).map(({ label }) => label)
    expect(labels(["tr", "en"])).toEqual(["Kind", "TC kimlik no"])
    expect(labels(["de", "en"])).toEqual(["Kind", "ID number"])
  })

  it("keeps known answers and names the first one that is wrong", () => {
    expect(read({ "invoice.idNo": " 1 ", "gone.field": "x" })).toEqual({
      answers: [{ app: "invoice", key: "idNo", label: "TC kimlik no", value: "1" }],
      refused: null,
    })
    expect(read({ "invoice.idNo": "1", "invoice.kind": "firm" }).answers[0]).toEqual({
      app: "invoice",
      key: "kind",
      label: "Kind",
      value: "firm",
      text: "Firm",
    })
    expect(read({}).refused).toBe("invoice.idNo")
    expect(read({ "invoice.idNo": "1", "invoice.kind": "other" }).refused).toBe("invoice.kind")
    expect(read({ "invoice.idNo": "1".repeat(201) }).refused).toBe("invoice.idNo")
  })
})
