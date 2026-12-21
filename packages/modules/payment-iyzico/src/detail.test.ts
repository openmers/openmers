import { describe, expect, it } from "vitest"
import { normalizeDetail } from "./detail"

describe("normalizeDetail", () => {
  it("returns refundSync when a top-level refunded price is set, whatever the status", () => {
    expect(
      normalizeDetail(
        { paymentId: "p1", paymentStatus: "SUCCESS", refundedPrice: "10.5", currency: "TRY" },
        "fb",
      ),
    ).toEqual({
      kind: "refundSync",
      eventId: "iyzico:p1:SUCCESS",
      reference: "p1",
      refundedAmount: 1050,
      currency: "TRY",
    })
  })

  it("sums item refunds when the top-level refunded price is missing", () => {
    const result = normalizeDetail(
      {
        paymentStatus: "SUCCESS",
        currency: "USD",
        itemTransactions: [{ refundedPrice: "1.25" }, { price: "3" }, { refundedPrice: 2 }],
      },
      "fb",
    )
    expect(result).toMatchObject({ kind: "refundSync", reference: "fb", refundedAmount: 325 })
  })

  it("maps SUCCESS without any price to paid with amount 0", () => {
    expect(normalizeDetail({ paymentStatus: "SUCCESS", basketId: "res_1" }, "fb")).toEqual({
      kind: "paid",
      eventId: "iyzico:fb:SUCCESS",
      reservationPublicId: "res_1",
      reference: "fb",
      amount: 0,
      currency: "TRY",
      captured: true,
    })
  })

  it("settles on the merchant price when paidPrice carries an installment fee", () => {
    const result = normalizeDetail(
      {
        paymentStatus: "SUCCESS",
        paidPrice: "1080.00",
        price: "1000.00",
        conversationId: "c",
        basketId: "b",
      },
      "fb",
    )
    expect(result).toMatchObject({ kind: "paid", amount: 100000, reservationPublicId: "c" })
  })

  it("falls back to paidPrice when price is missing", () => {
    const result = normalizeDetail({ paymentStatus: "SUCCESS", paidPrice: "12" }, "fb")
    expect(result).toMatchObject({ kind: "paid", amount: 1200 })
  })

  it("maps FAILURE to a retryable release and anything else to pending", () => {
    expect(normalizeDetail({ paymentStatus: "FAILURE" }, "fb")).toEqual({
      kind: "release",
      eventId: "iyzico:fb:FAILURE",
      reservationPublicId: "",
      reference: "fb",
      retryable: true,
    })
    expect(normalizeDetail({}, "fb")).toEqual({
      kind: "pending",
      eventId: "iyzico:fb:UNKNOWN",
      reservationPublicId: "",
      reference: "fb",
    })
  })
})
