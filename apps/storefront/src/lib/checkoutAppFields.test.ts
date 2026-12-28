import { RpcError } from "@openmers/contract/client"
import { expect, it, vi } from "vitest"
import { runCheckoutAction } from "./checkout"
import {
  answerCookies,
  answerLines,
  answersInCookies,
  type CheckoutAppField,
  paymentFields,
  readAppFields,
} from "./checkoutAppFields"

const context = {
  checkoutPath: "/checkout",
  cartPath: "/cart",
  companyPath: "/account/company",
  headers: {},
}

function orderForm() {
  const form = new FormData()
  form.set("action", "place")
  form.set("paymentMethod", "cod")
  form.set("app:invoice.idNo", " 123 ")
  form.set("app:invoice.firm", "")
  return form
}

it("sends what the buyer filled in for an app and hands back its refusal", async () => {
  const refused = { field: "invoice.idNo", message: "Not valid" }
  const reserve = vi.fn().mockRejectedValue(new RpcError("INVALID_INPUT", { data: { refused } }))
  const result = await runCheckoutAction(orderForm(), { checkout: { reserve } } as never, context)
  expect(reserve).toHaveBeenCalledWith(
    expect.objectContaining({ appFields: { "invoice.idNo": "123" } }),
  )
  expect(result).toMatchObject({ kind: "error", code: "app_refused", refusal: refused })
  expect(readAppFields(orderForm())).toEqual({ "invoice.idNo": "123" })
})

const withCookies = (cookies: string[]) =>
  new Headers({ cookie: cookies.map((cookie) => cookie.split(";")[0]).join("; ") })

it("keeps what was answered with the address until the order, and forgets what was cleared", () => {
  const first = answerCookies(new Headers(), {
    "nick.name": "Çiçek; a=b",
    "nick.gift": "yes",
    "bad id;": "x",
  })
  expect(first).toHaveLength(2)
  const headers = withCookies(first)
  expect(answersInCookies(headers)).toEqual({ "nick.name": "Çiçek; a=b", "nick.gift": "yes" })
  const second = answerCookies(headers, { "nick.name": "Ada" })
  expect(second).toEqual([
    expect.stringMatching(/^om_field\.nick\.name=Ada; .*Max-Age=86400/),
    expect.stringMatching(/^om_field\.nick\.gift=; .*Max-Age=0/),
  ])
  expect(answersInCookies(new Headers({ cookie: "om_field.a.b=%E0; other=1" }))).toEqual({})
})

it("asks a field of the address with the payment only when it was not answered there", () => {
  const field = (id: string, more: Partial<CheckoutAppField> = {}): CheckoutAppField => ({
    id,
    label: id,
    type: "text",
    required: false,
    place: "address",
    options: [],
    ...more,
  })
  const nick = field("a.nick")
  const must = field("a.must", { required: true, place: "contact" })
  const note = field("a.note", { place: "payment" })
  const fields = [nick, must, note]
  const ask = (answers: Record<string, string>, collected = false, refused: string | null = null) =>
    paymentFields(fields, answers, { collected, refused })
  expect(ask({ "a.nick": "Ada", "a.must": "1" })).toEqual({ asked: [note], carried: [nick, must] })
  expect(ask({}).asked).toEqual([must, note])
  expect(ask({}, true).asked).toEqual(fields)
  expect(ask({ "a.nick": "Ada", "a.must": "1" }, false, "a.nick").asked).toEqual([nick, note])
  expect(answerLines(fields, { "a.nick": "Ada", "a.note": "x" })).toEqual(["a.nick: Ada"])
})
