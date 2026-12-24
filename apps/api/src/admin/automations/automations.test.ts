import { expect, it } from "vitest"
import { twoChannels } from "../__testing__/twoChannels"

it("lists, edits and refuses to turn on without an e-mail service", async () => {
  const t = await twoChannels()
  expect((await t.send("automations/list", {})).status).toBe(401)

  const listed = await t.asOwner("automations/list", {})
  const { items } = listed.body as { items: { kind: string; enabled: boolean }[] }
  expect(items.map(({ kind }) => kind)).toEqual([
    "welcome",
    "first_order",
    "second_order",
    "win_back",
  ])
  expect(items.some(({ enabled }) => enabled)).toBe(false)

  const saved = await t.asOwner("automations/update", { kind: "welcome", subject: "Hello" })
  expect(saved.body).toMatchObject({ kind: "welcome", subject: "Hello", enabled: false })
  expect((await t.asOwner("automations/update", { kind: "welcome", enabled: true })).status).toBe(
    409,
  )
  expect((await t.asOwner("automations/testSend", { kind: "welcome" })).status).toBe(409)
  expect((await t.asOwner("automations/update", { kind: "nope" })).status).toBe(400)
})
