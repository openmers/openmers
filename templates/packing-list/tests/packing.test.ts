import type { AppRecord } from "@openmers/app"
import { openShop } from "@openmers/app/testing"
import { expect, it } from "vitest"
import type { Task } from "../lib/task"

it("puts a new order on the list until someone packs it", async () => {
  const shop = await openShop()
  const order = await shop.visitor().order({ quantity: 2 })
  const [task] = await shop.admin<AppRecord<Task>[]>("list")
  expect(task).toMatchObject({
    key: order.id,
    data: { number: order.number, lines: [{ name: "Pen", quantity: 2 }], packedBy: null },
  })

  await shop.admin("pack", order.id)
  // the same event once more changes nothing
  await shop.event("order.placed", { order: order.id })
  expect(await shop.admin("list")).toMatchObject([{ data: { packedBy: "App" } }])
})

it("takes a cancelled order off the list", async () => {
  const shop = await openShop()
  const order = await shop.visitor().order()
  await shop.event("order.cancelled", { order: order.id })
  expect(await shop.admin("list")).toEqual([])
  await expect(shop.admin("pack", order.id)).rejects.toThrow("no longer on the list")
})
