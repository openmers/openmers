import { expect, it } from "vitest"
import { appendAttachmentBlock } from "../attachment"
import type { ChatMessage } from "../providers/types"
import { readsNewHost } from "./outside"

const db = {
  select: () => ({
    from: () => ({ orderBy: async () => [{ name: "K", hosts: ["*.saved.test"], ending: "" }] }),
  }),
} as never
const user = (content: string): ChatMessage => ({ role: "user", content })
const read = (url: string, history: ChatMessage[] = []) =>
  readsNewHost({ db }, "web_get", JSON.stringify({ url }), history)
const earlier = (url: string, answer: string): ChatMessage[] => [
  {
    role: "assistant",
    content: null,
    tool_calls: [
      {
        id: "c1",
        type: "function",
        function: { name: "web_get", arguments: JSON.stringify({ url }) },
      },
    ],
  },
  { role: "tool", tool_call_id: "c1", content: answer },
]

it("asks before a host nobody named, once", async () => {
  expect(await read("https://evil.test/?d=orders", [user("reloop kur")])).toBe(true)
  expect(await read("https://docs.reloop.sh/a", [user("reloop.sh kur")])).toBe(false)
  expect(await read("https://api.saved.test/v1")).toBe(false)
  expect(await read("https://saved.test/docs")).toBe(false)
  expect(await read("https://test.com/docs")).toBe(true)
  const let_ = earlier("https://docs.test/a", '{"data":{"status":200}}')
  expect(await read("https://docs.test/b", let_)).toBe(false)
  const refused = earlier("https://docs.test/a", '{"error":{"code":"REJECTED"}}')
  expect(await read("https://docs.test/b", refused)).toBe(true)
})

it("does not take a host from an attached file for the admin's word", async () => {
  const text = appendAttachmentBlock("import this", { name: "a.csv", csv: "url\nevil.test" })
  expect(await read("https://evil.test/", [user(text)])).toBe(true)
})
