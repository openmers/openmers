import { renderHook } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { useFragmentToken } from "./useFragmentToken"

const navigate = vi.fn()
// The router hands over `location.hash` without the leading `#` (URL `#token=abc` -> "token=abc").
let location = { pathname: "/reset-password", hash: "" }

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => navigate,
  useLocation: () => location,
}))

beforeEach(() => navigate.mockReset())

describe("useFragmentToken", () => {
  it("returns the token and clears the fragment", () => {
    location = { pathname: "/reset-password", hash: "token=abc" }
    const { result } = renderHook(() => useFragmentToken())
    expect(result.current).toBe("abc")
    expect(navigate).toHaveBeenCalledWith({ to: "/reset-password", hash: "", replace: true })
  })

  it("returns an empty token for a fragment without one, still clearing it", () => {
    location = { pathname: "/reset-password", hash: "other=1" }
    const { result } = renderHook(() => useFragmentToken())
    expect(result.current).toBe("")
    expect(navigate).toHaveBeenCalledWith({ to: "/reset-password", hash: "", replace: true })
  })

  it("keeps the token after the fragment is gone and does not navigate again", () => {
    location = { pathname: "/reset-password", hash: "token=abc" }
    const { result, rerender } = renderHook(() => useFragmentToken())
    location = { pathname: "/reset-password", hash: "" }
    rerender()
    expect(result.current).toBe("abc")
    expect(navigate).toHaveBeenCalledTimes(1)
  })

  it("does nothing without a fragment", () => {
    location = { pathname: "/reset-password", hash: "" }
    const { result } = renderHook(() => useFragmentToken())
    expect(result.current).toBe("")
    expect(navigate).not.toHaveBeenCalled()
  })
})
