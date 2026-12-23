import { renderHook } from "@testing-library/react"
import { beforeEach, expect, it } from "vitest"
import { $adminScreen } from "./adminScreen"
import { useShowDraft } from "./useShowDraft"

type View = NonNullable<Parameters<typeof useShowDraft>[0]>

beforeEach(() => $adminScreen.set(null))

const view = (status: string, writtenAt: number, id = "ags_1") =>
  ({
    session: { id, status },
    messages: [
      { seq: 1, role: "user" },
      { seq: 5, role: "user" },
    ],
    toolCalls: [
      {
        messageSeq: writtenAt,
        name: "storeApps_drafts_files_write",
        status: "done",
        input: '{"files":[],"id":"sad_1"}',
      },
    ],
  }) as unknown as View

const after = (...views: View[]) => {
  const { rerender } = renderHook(({ shown }) => useShowDraft(shown), {
    initialProps: { shown: views[0] },
  })
  for (const shown of views.slice(1)) rerender({ shown })
  return $adminScreen.get()?.path
}

it("opens the review of a draft once the agent is done writing it", () => {
  expect(after(view("running", 6))).toBeUndefined()
  expect(after(view("running", 6), view("idle", 6))).toBe("/settings/apps/drafts/sad_1")
})

it("leaves the screen alone for old drafts, old chats and failed turns", () => {
  expect(after(view("running", 2), view("idle", 2))).toBeUndefined()
  expect(after(view("idle", 6))).toBeUndefined()
  expect(after(view("running", 6), view("idle", 6, "ags_2"))).toBeUndefined()
  expect(after(view("running", 6), view("error", 6))).toBeUndefined()
})
