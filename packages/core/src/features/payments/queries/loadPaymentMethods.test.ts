import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { NOW, paymentMethodHarness } from "../admin/__testing__/harness"
import { loadPaymentMethods } from "./loadPaymentMethods"

describeOnTargets("loadPaymentMethods handler_args JSON", (getDb) => {
  it("parses valid handler_args unchanged and falls back to {} for malformed JSON", async () => {
    const s = await paymentMethodHarness(getDb())
    s.db
      .prepare(
        `INSERT INTO payment_methods
           (code, name, position, handler_code, handler_args, enabled, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
      )
      .run("valid", "Valid", 0, "manual", '{"accountName":"Acme"}', NOW, NOW)
    s.db
      .prepare(
        `INSERT INTO payment_methods
           (code, name, position, handler_code, handler_args, enabled, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
      )
      .run("broken", "Broken", 1, "manual", "{broken", NOW, NOW)
    const rows = await loadPaymentMethods(s.p)
    expect(rows.find((row) => row.code === "valid")?.handlerArgs).toEqual({
      accountName: "Acme",
    })
    expect(rows.find((row) => row.code === "broken")?.handlerArgs).toEqual({})
  })
})
