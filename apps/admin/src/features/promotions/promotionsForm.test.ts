import { describe, expect, it } from "vitest"
import {
  buildCreate,
  buildUpdate,
  emptyPromotion,
  type PromotionDetail,
  type PromotionFormValues,
  toLocalInput,
  toValues,
} from "./promotionsForm"

const detail: PromotionDetail = {
  publicId: "promo_1",
  name: "Summer",
  version: 3,
  startsAt: null,
  endsAt: null,
  enabled: true,
  priority: 5,
  couponCode: null,
  uniqueCodes: false,
  usageLimit: null,
  perCustomerLimit: null,
  used: 0,
  stackable: false,
  combinesWith: null,
  applyToContract: true,
  tags: [],
  createdAt: 0,
  updatedAt: 0,
  conditions: [{ code: "minAmount", args: { amount: 500 } }],
  actions: [{ code: "shippingPercent", args: { bp: 1000 } }],
  channelIds: ["ch_1"],
}

const values = (patch: Partial<PromotionFormValues> = {}): PromotionFormValues => ({
  ...emptyPromotion,
  method: "automatic",
  name: "Summer",
  actions: [{ id: "a1", code: "shippingPercent", args: { bp: "1000" } }],
  ...patch,
})

describe("toLocalInput", () => {
  it("is empty when unset", () => {
    expect(toLocalInput(null)).toBe("")
    expect(toLocalInput(undefined)).toBe("")
  })

  it("round-trips a minute-precision local time", () => {
    const ms = new Date(2026, 0, 2, 3, 4).getTime()
    const text = toLocalInput(ms)
    expect(text).toBe("2026-01-02T03:04")
    expect(new Date(text).getTime()).toBe(ms)
  })
})

describe("toValues", () => {
  it("maps nulls to empty strings and copies rules and channels", () => {
    const form = toValues(detail)
    expect(form).toMatchObject({
      name: "Summer",
      couponCode: "",
      startsAt: "",
      endsAt: "",
      priority: "5",
      usageLimit: "",
      perCustomerLimit: "",
      enabled: true,
      applyToContract: true,
      channelIds: ["ch_1"],
    })
    expect(form.conditions).toEqual([
      {
        id: expect.any(String),
        code: "minAmount",
        args: expect.objectContaining({ amount: "500" }),
      },
    ])
    expect(form.channelIds).not.toBe(detail.channelIds)
  })

  it("keeps set limits as text", () => {
    const form = toValues({ ...detail, usageLimit: 0, perCustomerLimit: 2, couponCode: "SUN" })
    expect(form).toMatchObject({ usageLimit: "0", perCustomerLimit: "2", couponCode: "SUN" })
  })
})

describe("buildCreate", () => {
  it("trims and converts a valid form", () => {
    const { input, errors } = buildCreate(
      values({
        name: "  Summer ",
        method: "code",
        couponCode: " SUN ",
        priority: " 2 ",
        usageLimit: "10",
        conditions: [{ id: "r1", code: "minAmount", args: { amount: "500" } }],
      }),
    )
    expect(errors).toEqual({})
    expect(input).toMatchObject({
      name: "Summer",
      couponCode: "SUN",
      priority: 2,
      usageLimit: 10,
      perCustomerLimit: null,
      startsAt: null,
      endsAt: null,
      conditions: [{ code: "minAmount", args: { amount: 500 } }],
      actions: [{ code: "shippingPercent", args: { bp: 1000 } }],
    })
  })

  it("asks for the code of a code, and names the promotion after it", () => {
    expect(buildCreate(values({ method: "code" })).errors.couponCode).toBe("Enter a code.")
    const { input } = buildCreate(values({ method: "code", name: "", couponCode: "SUN" }))
    expect(input).toMatchObject({ name: "SUN", couponCode: "SUN" })
    const left = buildCreate(values({ couponCode: "SUN" })).input
    expect(left.couponCode).toBeNull()
    expect(left.uniqueCodes).toBeUndefined()
    expect(buildCreate(values({ method: "codes" })).input.uniqueCodes).toBe(true)
  })

  it("needs an action, or the promotion would save the buyer nothing", () => {
    expect(buildCreate(values({ actions: [] })).errors.actions).toContain("at least one action")
  })

  it("reports field errors", () => {
    const { input, errors } = buildCreate(
      values({
        name: " ",
        couponCode: "x".repeat(101),
        startsAt: "not a date",
        priority: "1.5",
        usageLimit: "-1",
        perCustomerLimit: "abc",
        conditions: [{ id: "r1", code: "nope", args: {} }],
      }),
    )
    expect(Object.keys(errors).sort()).toEqual(
      [
        "conditions",
        "couponCode",
        "name",
        "perCustomerLimit",
        "priority",
        "startsAt",
        "usageLimit",
      ].sort(),
    )
    expect(Number.isNaN(input.startsAt)).toBe(true)
    expect(input.priority).toBe(0)
  })

  it("requires a priority", () => {
    expect(buildCreate(values({ priority: "" })).errors.priority).toBe("Priority is required.")
  })
})

describe("buildUpdate", () => {
  it("targets the loaded version with a full patch", () => {
    const { input, errors } = buildUpdate(detail, toValues(detail))
    expect(errors).toEqual({})
    expect(input.publicId).toBe("promo_1")
    expect(input.version).toBe(3)
    expect(input.patch).toMatchObject({
      name: "Summer",
      priority: 5,
      couponCode: null,
      usageLimit: null,
      conditions: [{ code: "minAmount", args: { amount: 500 } }],
    })
  })
})
