import { describe, expect, it } from "vitest"
import { type H, HOST, harness, setupAndLogin } from "../products/__testing__/harness"

const send = (h: H, path: string, input: unknown, cookie: string) =>
  h.app.request(`http://${HOST}/rpc/admin/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify(input ?? {}),
  })

describe("admin agentMemory routes", () => {
  it("creates, lists, updates and deletes channel-scoped memory", async () => {
    const h = await harness()
    h.setup()
    const cookie = await setupAndLogin(h)
    const createdRes = await send(
      h,
      "agentMemory/create",
      { kind: "rule", content: "Always answer briefly." },
      cookie,
    )
    expect(createdRes.status).toBe(200)
    const created = (await createdRes.json()) as { publicId: string; kind: string }
    expect(created.publicId).toMatch(/^agm_/)

    const listMain = await send(h, "agentMemory/list", {}, cookie)
    expect(listMain.status).toBe(200)
    expect(((await listMain.json()) as { items: unknown[] }).items).toHaveLength(1)

    const updateRes = await send(
      h,
      "agentMemory/update",
      { publicId: created.publicId, content: "Be very brief." },
      cookie,
    )
    expect(updateRes.status).toBe(200)
    expect(await updateRes.json()).toMatchObject({ content: "Be very brief." })

    const deleteRes = await send(h, "agentMemory/delete", { publicId: created.publicId }, cookie)
    expect(deleteRes.status).toBe(200)
    expect(await deleteRes.json()).toMatchObject({ ok: true })
    const listAfter = await send(h, "agentMemory/list", {}, cookie)
    expect(((await listAfter.json()) as { items: unknown[] }).items).toEqual([])
  })
})
