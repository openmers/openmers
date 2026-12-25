import { openShop } from "@openmers/app/testing"
import { expect, it } from "vitest"
import type { ListedTask } from "../lib/task"

it("keeps who added and who finished a task", async () => {
  const shop = await openShop()
  await shop.admin("add", " Call the courier ")
  const [task] = await shop.admin<ListedTask[]>("list")
  expect(task).toMatchObject({ text: "Call the courier", addedBy: "App", doneBy: null })

  await shop.admin("finish", { key: task?.key, done: true })
  expect(await shop.admin("list")).toMatchObject([{ doneBy: "App" }])

  await shop.admin("remove", task?.key)
  expect(await shop.admin("list")).toEqual([])
})

it("says what is wrong", async () => {
  const shop = await openShop()
  await expect(shop.admin("add", "  ")).rejects.toThrow("1 to 200")
  await expect(shop.admin("finish", { key: "gone", done: true })).rejects.toThrow("deleted")
})
