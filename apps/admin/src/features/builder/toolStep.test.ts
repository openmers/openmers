import { expect, it } from "vitest"
import { AGENT_TOOL_NAMES } from "../../../../../packages/core/src/features/agents/toolNames"
import { toolStep } from "./toolStep"

it.each([
  ["products_list", "Read products"],
  ["reports_topProducts", "Read reports"],
  ["products_variants_create", "Added to products"],
  ["customers_deleteAddress", "Removed from customers"],
  ["orders_amend", "Changed orders"],
  ["campaigns_testSend", "Sent: campaigns"],
  ["tools_open", "Got its tools ready"],
  ["telegram_status", "Read Telegram"],
])("says what %s did", (name, text) => {
  expect(toolStep(name, true)).toBe(text)
})

it("has words for every tool of the assistant", () => {
  expect(AGENT_TOOL_NAMES.filter((name) => toolStep(name, false) === name)).toEqual([])
})
