import { afterEach, describe, expect, it } from "vitest"
import { STRIPE_SECRETS } from "../../commerce/stripe"
import { admin, commerceHarness, HOST } from "../../shop/checkout/testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

const VALUE = "sk_test_never_returned"

describe("admin payment credentials", () => {
  it("stores a provider key without ever returning, logging or auditing its value", async () => {
    const h = await commerceHarness(closers)
    const a = await admin(h)
    const get = () => a.call("admin/paymentCredentials/get", { handlerCode: "stripe" })
    expect((await get()).json).toEqual({
      vaultReady: true,
      fields: [
        { name: "secretKey", isSet: false },
        { name: "webhookSecret", isSet: false },
      ],
    })
    const set = await a.call("admin/paymentCredentials/set", {
      handlerCode: "stripe",
      name: "secretKey",
      value: ` ${VALUE} `,
    })
    expect(set.json).toEqual({ ok: true })
    const after = await get()
    expect(after.json.fields).toContainEqual({ name: "secretKey", isSet: true })
    expect(JSON.stringify(after.json)).not.toContain(VALUE)
    expect(h.one<number>("SELECT count(*) FROM audit_log WHERE action = 'secrets:write'")).toBe(1)
    expect(
      h.one<number>("SELECT count(*) FROM audit_log WHERE instr(coalesce(after, ''), ?)", VALUE),
    ).toBe(0)
    expect(STRIPE_SECRETS.secretKey.key).toBe(
      h.one<string>("SELECT key FROM secrets WHERE scope = 'global'"),
    )
  })

  it("refuses unknown names and anonymous callers", async () => {
    const h = await commerceHarness(closers)
    const a = await admin(h)
    for (const input of [
      { handlerCode: "stripe", name: "constructor", value: "x" },
      { handlerCode: "constructor", name: "name", value: "x" },
      { handlerCode: "bankTransfer", name: "secretKey", value: "x" },
    ]) {
      expect((await a.call("admin/paymentCredentials/set", input)).status).toBe(400)
    }
    const input = { handlerCode: "stripe", name: "secretKey", value: "x" }
    expect((await h.client().call("admin/paymentCredentials/set", input)).status).toBe(401)
    expect(h.one<number>("SELECT count(*) FROM secrets")).toBe(0)
  })

  it("reaches a provider method by its handler code when the shop named it differently", async () => {
    const h = await commerceHarness(closers)
    const a = await admin(h)
    await a.call("admin/paymentMethods/create", {
      code: "kart",
      name: "Card",
      handlerCode: "iyzico",
      handlerArgs: { mode: "sandbox" },
    })
    const send = (code: string) =>
      h.app.request(`http://${HOST}/hooks/payments/${code}`, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: "token=tok-1",
      })
    expect((await send("iyzico")).status).toBe(303)
    expect((await send("kart")).status).toBe(303)
    expect((await send("stripe")).status).toBe(404)
  })
})
