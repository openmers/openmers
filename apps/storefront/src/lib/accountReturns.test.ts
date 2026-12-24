import { describe, expect, it } from "vitest"
import { toReturnListModel } from "./accountOrders"
import { returnErrorCode, returnErrorMessage, returnStatusMessage } from "./returnForm"
import { toReturnSettingsModel } from "./returnSettings"

describe("return presentation and error mapping", () => {
  it("maps return settings and summaries", () => {
    expect(
      toReturnSettingsModel({
        maxDays: 14,
        description: "Send it back",
        customerCanRequest: true,
        returnAddress: "1 Street",
      }),
    ).toEqual({
      canRequest: true,
      description: "Send it back",
      maxDays: 14,
      returnAddress: "1 Street",
    })
    const row = {
      id: "ret_1",
      orderId: "ord_1",
      state: "requested",
      kind: "other",
      createdAt: 1704164640000,
      noticeAt: null,
      rejectionReason: "stale",
      returnCode: "RMA-1",
      shipmentCarrier: "Post",
    } as const
    const rows = toReturnListModel(
      [row, { ...row, id: "ret_2", state: "rejected", rejectionReason: "Item was used" }],
      "en",
    )
    expect(rows[0]?.state).toBe("requested")
    expect(rows[0]?.rejectionReason).toBeNull()
    expect(rows[0]).toMatchObject({ returnCode: "RMA-1", carrier: "Post" })
    expect(rows[1]?.rejectionReason).toBe("Item was used")
  })

  it("maps known API codes and falls back for unknown ones", () => {
    expect(returnErrorCode("WINDOW_CLOSED")).toBe("window_closed")
    expect(returnErrorCode("CUSTOMER_RETURNS_DISABLED")).toBe("returns_disabled")
    expect(returnErrorCode("INVALID_INPUT")).toBe("invalid_return")
    expect(returnErrorCode("CONFLICT")).toBe("invalid_return")
    expect(returnErrorCode("NOT_FOUND")).toBe("invalid_return")
    expect(returnErrorCode("SOMETHING")).toBe("request_failed")
    expect(returnErrorMessage("window_closed")).toMatch(/window/)
    expect(returnErrorMessage("unknown")).toMatch(/went wrong/)
    expect(returnErrorMessage(null)).toBeNull()
    expect(returnStatusMessage("return_requested")).toMatch(/received/)
    expect(returnStatusMessage("other")).toBeNull()
  })
})
