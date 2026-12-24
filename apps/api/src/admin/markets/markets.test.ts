import { admin } from "@openmers/contract"
import { describe, expect, it } from "vitest"
import { agentTools } from "../../features/agent/tools/registry"
import { rpcTestClient } from "../../rpc/__testing__/hc"
import { HOST, harness, setupAndLogin } from "../products/__testing__/harness"

describe("admin markets endpoints and agent tools", () => {
  it("creates, updates, lists and deletes markets on the current channel", async () => {
    const h = await harness()
    const markets = rpcTestClient(h.app, HOST, await setupAndLogin(h)).admin.markets
    const listed = await markets.list.$post({ json: {} })
    expect(listed.status).toBe(200)
    expect(await listed.json()).toEqual([])

    const created = await markets.create.$post({
      json: { name: "EU", currency: "USD", lang: "en" },
    })
    expect(created.status).toBe(200)
    const body = (await created.json()) as { item: { id: string; name: string } }
    expect(body.item.name).toBe("EU")

    const dup = await markets.create.$post({ json: { name: "EU", currency: "USD", lang: "en" } })
    expect(dup.status).toBe(409)

    const updated = await markets.update.$post({
      json: { id: body.item.id, patch: { enabled: false } },
    })
    expect(updated.status).toBe(200)
    expect(((await updated.json()) as { item: { enabled: boolean } }).item.enabled).toBe(false)

    const removed = await markets.delete.$post({ json: { id: body.item.id } })
    expect(removed.status).toBe(200)
    expect((await markets.delete.$post({ json: { id: body.item.id } })).status).toBe(404)
  })

  it("drops the cached shop info on every saved write, not on reads or refusals", async () => {
    const h = await harness()
    const purged: string[][] = []
    h.platform.purge = async (tags: readonly string[]) => {
      purged.push([...tags])
    }
    const client = rpcTestClient(h.app, HOST, await setupAndLogin(h)).admin
    await client.markets.create.$post({ json: { name: "EU", currency: "USD", lang: "en" } })
    expect(purged).toEqual([["shell", "pages"]])
    await client.markets.list.$post({ json: {} })
    await client.markets.create.$post({ json: { name: "EU", currency: "USD", lang: "en" } })
    expect(purged).toHaveLength(1)
    await client.checkout.fields.update.$post({ json: { company: "hidden" } })
    expect(purged).toHaveLength(2)
  })

  it("exposes markets_list/create/update/delete agent tools", () => {
    const names = agentTools(admin).map((tool) => tool.name)
    expect(names).toContain("markets_list")
    expect(names).toContain("markets_create")
    expect(names).toContain("markets_update")
    expect(names).toContain("markets_delete")
  })
})
