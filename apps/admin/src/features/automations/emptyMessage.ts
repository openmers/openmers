import type { rpc } from "../../lib/api"

type Written = NonNullable<Parameters<typeof rpc.admin.automations.create>[0]>["messages"]

/** A message to be written; one added to an automation waits a day and stays off until it is ready. */
export const emptyMessage = (first: boolean): NonNullable<Written>[number] => ({
  channel: "email",
  active: first,
  waitHours: first ? 1 : 24,
  orderNumber: null,
  unlessOrdered: false,
  subject: "",
  previewText: "",
  blocks: [{ type: "text", html: "" }],
})
