import { describe, expect, it } from "vitest"
import { scopedAdmin } from "../products/__testing__/scopedAdmin"

describe("admin saved views", () => {
  it("keeps each person's views apart", async () => {
    const { owner, scoped } = await scopedAdmin(["products:read"])
    const view = {
      screen: "products" as const,
      name: "Low drafts",
      filters: { status: "draft" },
      hidden: ["slug"],
    }
    const created = await owner.savedViews.create.$post({ json: view })
    expect(created.status).toBe(200)
    const { id } = (await created.json()) as { id: string }
    const read = async (who: typeof owner) =>
      (await who.savedViews.list.$post({ json: { screen: "products" } })).json()
    expect(await read(owner)).toEqual({
      items: [{ id, name: "Low drafts", filters: { status: "draft" }, hidden: ["slug"] }],
    })
    expect(await read(scoped)).toEqual({ items: [] })
    expect((await scoped.savedViews.delete.$post({ json: { id } })).status).toBe(404)
    expect((await owner.savedViews.delete.$post({ json: { id } })).status).toBe(200)
    expect(await read(owner)).toEqual({ items: [] })
  })
})
