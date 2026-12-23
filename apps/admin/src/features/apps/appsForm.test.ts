import { RpcError } from "@openmers/contract/client"
import { describe, expect, it } from "vitest"
import { toApiError } from "../../lib/apiError"
import {
  type AppListItem,
  permissionsLabel,
  serverErrorMessage,
  statusColor,
  statusLabel,
} from "./appsForm"

function app(over: Partial<AppListItem>): AppListItem {
  return { ...over } as AppListItem
}

describe("status", () => {
  it("maps each status to its label and color", () => {
    expect([statusLabel("active"), statusColor("active")]).toEqual(["Active", "green"])
    expect([statusLabel("installing"), statusColor("installing")]).toEqual(["Installing", "orange"])
    expect([statusLabel("uninstalled"), statusColor("uninstalled")]).toEqual([
      "Uninstalled",
      "grey",
    ])
  })

  it("labels an empty permission list", () => {
    expect(permissionsLabel([])).toBe("None")
    expect(permissionsLabel(["a", "b"])).toBe("a, b")
  })
})

describe("serverErrorMessage", () => {
  it("prefers a specific API message", () => {
    const error = new RpcError("CONFLICT", { message: "no suspended webhook subscription" })
    expect(serverErrorMessage(error)).toBe("no suspended webhook subscription")
  })

  it("falls back to the generic mapping for a humanized code or a non-RPC error", () => {
    const humanized = new RpcError("NOT_FOUND")
    expect(serverErrorMessage(humanized)).toBe(toApiError(humanized).message)
    expect(serverErrorMessage(new TypeError("fetch failed"))).toBe(
      toApiError(new TypeError("x")).message,
    )
  })
})
