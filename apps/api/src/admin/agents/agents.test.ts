import { describe, expect, it } from "vitest"
import { type H, HOST, harness, setupAndLogin } from "../products/__testing__/harness"

const send = (h: H, path: string, input: unknown, cookie: string) =>
  h.app.request(`http://${HOST}/rpc/admin/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify(input ?? {}),
  })

describe("admin agents routes", () => {
  it("lists templates and manages channel-scoped agents", async () => {
    const h = await harness()
    h.setup()
    const cookie = await setupAndLogin(h)

    const templatesRes = await send(h, "agents/templates", {}, cookie)
    expect(templatesRes.status).toBe(200)
    const templates = (await templatesRes.json()) as { items: { key: string }[] }
    expect(templates.items).toHaveLength(12)

    const createdRes = await send(
      h,
      "agents/create",
      { templateKey: "weekly_sales_summary" },
      cookie,
    )
    expect(createdRes.status).toBe(200)
    const created = (await createdRes.json()) as {
      publicId: string
      source: string
      templateKey: string
    }
    expect(created.publicId).toMatch(/^agt_/)
    expect(created.source).toBe("template")
    expect(created.templateKey).toBe("weekly_sales_summary")

    const getRes = await send(h, "agents/get", { publicId: created.publicId }, cookie)
    expect(getRes.status).toBe(200)
    expect(await getRes.json()).toMatchObject({ publicId: created.publicId })

    const listRes = await send(h, "agents/list", {}, cookie)
    expect(listRes.status).toBe(200)
    expect(((await listRes.json()) as { items: unknown[] }).items).toHaveLength(1)

    const updateRes = await send(
      h,
      "agents/update",
      { publicId: created.publicId, enabled: false, name: "Weekly digest" },
      cookie,
    )
    expect(updateRes.status).toBe(200)
    expect(await updateRes.json()).toMatchObject({ enabled: false, name: "Weekly digest" })

    const deleteRes = await send(h, "agents/delete", { publicId: created.publicId }, cookie)
    expect(deleteRes.status).toBe(200)
    expect(await deleteRes.json()).toMatchObject({ ok: true })
    const after = await send(h, "agents/list", {}, cookie)
    expect(((await after.json()) as { items: unknown[] }).items).toEqual([])
  })

  it("rejects invalid custom agents", async () => {
    const h = await harness()
    h.setup()
    const cookie = await setupAndLogin(h)
    const res = await send(
      h,
      "agents/create",
      {
        name: "Bad",
        category: "Content",
        triggerKind: "schedule",
        cron: "not cron",
        instructions: "Do things.",
      },
      cookie,
    )
    expect(res.status).toBe(400)
  })
})
