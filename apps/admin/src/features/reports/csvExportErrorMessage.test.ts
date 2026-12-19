import { describe, expect, it } from "vitest"
import { RpcError } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { csvExportErrorMessage } from "./useCsvExport"

describe("csvExportErrorMessage", () => {
  it("uses the API's own message", () => {
    expect(csvExportErrorMessage(new RpcError("CONFLICT", { message: "Too many rows" }))).toBe(
      "Too many rows",
    )
  })

  it("falls back to the code message when the API sent an empty one", () => {
    const error = new RpcError("FORBIDDEN", { message: "" })
    expect(csvExportErrorMessage(error)).toBe(toApiError(error).message)
    expect(csvExportErrorMessage(error)).toBe("You do not have permission for this action.")
  })

  it("maps a plain Error through toApiError", () => {
    const error = new Error("boom")
    expect(csvExportErrorMessage(error)).toBe(toApiError(error).message)
    expect(csvExportErrorMessage(error)).not.toBe("boom")
  })
})
