import { act, renderHook } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { useCursorPages } from "./useCursorPages"

function setup() {
  return renderHook(() => useCursorPages(20))
}

describe("useCursorPages", () => {
  it("starts on the first page without a cursor", () => {
    const { result } = setup()
    expect(result.current.cursor).toBeUndefined()
    expect(result.current.pagination("c1").state).toEqual({ pageIndex: 0, pageSize: 20 })
  })

  it("moves forward only when the API returned a next cursor", () => {
    const { result } = setup()
    act(() => result.current.pagination(null).onPaginationChange({ pageIndex: 1 }))
    expect(result.current.cursor).toBeUndefined()
    act(() => result.current.pagination(undefined).onPaginationChange({ pageIndex: 1 }))
    expect(result.current.pagination(null).state.pageIndex).toBe(0)
    act(() => result.current.pagination("c1").onPaginationChange({ pageIndex: 1 }))
    expect(result.current.cursor).toBe("c1")
    expect(result.current.pagination(null).state.pageIndex).toBe(1)
  })

  it("going back slices the cursor stack", () => {
    const { result } = setup()
    act(() => result.current.pagination("c1").onPaginationChange({ pageIndex: 1 }))
    act(() => result.current.pagination("c2").onPaginationChange({ pageIndex: 2 }))
    expect(result.current.cursor).toBe("c2")
    act(() => result.current.pagination(null).onPaginationChange({ pageIndex: 1 }))
    expect(result.current.cursor).toBe("c1")
    act(() => result.current.pagination(null).onPaginationChange({ pageIndex: 0 }))
    expect(result.current.cursor).toBeUndefined()
  })

  it("reset returns to the first page", () => {
    const { result } = setup()
    act(() => result.current.pagination("c1").onPaginationChange({ pageIndex: 1 }))
    act(() => result.current.reset())
    expect(result.current.cursor).toBeUndefined()
    expect(result.current.pagination(null).state.pageIndex).toBe(0)
  })
})
