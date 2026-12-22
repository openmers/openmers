import { RpcError } from "@openmers/contract/client"
import { describe, expect, it } from "vitest"
import { customerWriteMessage, isStaleWrite, toApiError } from "./apiError"
import { safeRedirect } from "./session"

describe("toApiError", () => {
  it("maps contract codes to their message", () => {
    expect(toApiError(new RpcError("CONFLICT"))).toEqual({
      code: "CONFLICT",
      message: "The record was changed by someone else. Reload and try again.",
    })
  })

  it("maps transport codes and hides unknown ones as INTERNAL", () => {
    expect(toApiError(new RpcError("BAD_REQUEST")).code).toBe("INVALID_INPUT")
    expect(toApiError(new RpcError("SOMETHING_ELSE")).code).toBe("INTERNAL")
    expect(toApiError(new Error("boom")).code).toBe("INTERNAL")
  })

  it("shows why the server refused, but never the text of a crash", () => {
    const text = (code: string, status: number, message?: string) =>
      toApiError(new RpcError(code, { status, message })).message
    expect(text("CONFLICT", 409, "SKU already in use: A1")).toBe("SKU already in use: A1.")
    expect(text("LAST_SUPERADMIN", 409, "keep one owner")).toBe("Keep one owner.")
    expect(text("INVALID_INPUT", 400, "slug is invalid")).toBe("Slug is invalid.")
    expect(text("CONFLICT", 409, "page was changed by another request")).toContain("Reload")
    expect(text("LEGAL_HOLD", 409)).toBe("Something went wrong on the server.")
    expect(text("INVALID_INPUT", 400, '[{"path":"x"}]')).toBe("Some fields are invalid.")
    expect(text("INTERNAL", 500, "no such table: x")).toBe("Something went wrong on the server.")
  })

  it("names the field the input check refused", () => {
    const issues = [{ path: ["input", "contactEmail"], message: "Invalid email address" }]
    const error = new RpcError("BAD_REQUEST", { status: 400, data: { issues } })
    expect(toApiError(error).message).toBe("Contact email: Invalid email address.")
  })

  it("reads the code of shell-level JSON errors and treats fetch failures as NETWORK", () => {
    const shell = new RpcError("CHANNEL_UNKNOWN", { status: 404 })
    expect(toApiError(shell).code).toBe("CHANNEL_UNKNOWN")
    expect(toApiError(new TypeError("Failed to fetch")).code).toBe("NETWORK")
  })
})

describe("isStaleWrite", () => {
  it("tells a lost race from a value already in use", () => {
    const conflict = (message: string) => new RpcError("CONFLICT", { status: 409, message })
    expect(isStaleWrite(conflict("version conflict: product changed by another write"))).toBe(true)
    expect(isStaleWrite(conflict("slug already in use for this language"))).toBe(false)
    expect(isStaleWrite(conflict("coupon code is already used"))).toBe(false)
  })
})

describe("customerWriteMessage", () => {
  it("explains a refused write on a shared customer and keeps other messages", () => {
    expect(customerWriteMessage(new RpcError("FORBIDDEN"))).toContain("channels you cannot manage")
    expect(customerWriteMessage(new RpcError("CONFLICT"))).toContain("changed by someone else")
  })
})

describe("safeRedirect", () => {
  it("follows only same-app paths", () => {
    expect(safeRedirect("/orders?x=1")).toBe("/orders?x=1")
    expect(safeRedirect("//evil.example")).toBe("/")
    expect(safeRedirect("https://evil.example")).toBe("/")
    expect(safeRedirect(undefined)).toBe("/")
  })
})
