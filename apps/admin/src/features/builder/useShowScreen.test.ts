import { renderHook } from "@testing-library/react"
import { beforeEach, expect, it } from "vitest"
import { $adminScreen } from "./adminScreen"
import { useShowScreen } from "./useShowScreen"

type View = NonNullable<Parameters<typeof useShowScreen>[0]>

beforeEach(() => $adminScreen.set(null))

const view = (status: string, paths: string[], id = "ags_1") =>
  ({
    session: { id, status },
    messages: [{ seq: 5, role: "user" }],
    toolCalls: paths.map((path, index) => ({
      callId: `c${index}`,
      messageSeq: 6,
      name: "admin_open",
      status: "done",
      input: JSON.stringify({ path }),
    })),
  }) as unknown as View

const shownAfter = (...views: View[]) => {
  const shown: (string | undefined)[] = []
  const stop = $adminScreen.listen((screen) => shown.push(screen?.path))
  const { rerender } = renderHook((props: { view: View }) => useShowScreen(props.view), {
    initialProps: { view: views[0] as View },
  })
  for (const next of views.slice(1)) rerender({ view: next })
  stop()
  return shown
}

it("shows each page the agent opens once, while it still works", () => {
  const tax = view("running", ["/settings/tax"])
  const both = ["/settings/tax", "/orders"]
  expect(shownAfter(view("running", []), tax, view("running", both), view("idle", both))).toEqual(
    both,
  )
})

it("shows a page opened before the first look at a running chat, and in a later turn", () => {
  expect(shownAfter(view("running", ["/orders"]))).toEqual(["/orders"])
  $adminScreen.set(null)
  expect(shownAfter(view("idle", ["/orders"]), view("idle", ["/orders", "/home"]))).toEqual([
    "/home",
  ])
})

it("opens nothing for an old chat or an address that leads nowhere", () => {
  expect(shownAfter(view("idle", ["/orders"]), view("idle", ["/home"], "ags_2"))).toEqual([])
  expect(shownAfter(view("running", []), view("running", ["//evil.example"]))).toEqual([])
})
