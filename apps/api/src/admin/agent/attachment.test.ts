import { afterEach, describe, expect, it } from "vitest"
import { fakeProvider } from "../../features/agent/__testing__/fakeProvider"
import { closeAll, harness, settle } from "./__testing__/harness"

afterEach(closeAll)

describe("agent CSV attachment", () => {
  it("appends the CSV block to stored content and strips it from the transcript", async () => {
    const { provider, requests } = fakeProvider([{ text: "Previewed." }])
    const h = await harness({ provider, effort: "high" })
    const { body: created } = await h.call("agent/sessions/create", {})
    const id = created.id as string
    const csv = "sku,name\nMUG-1,Blue mug"
    const res = await h.call("agent/send", {
      sessionId: id,
      text: "import this file",
      attachment: { name: "products.csv", csv },
    })
    expect(res.status).toBe(200)
    const view = await settle(h.call, id)
    expect(view.messages[0].text).toBe("import this file\n\nattached: products.csv")
    const sent = requests[0]?.messages.find((m) => m.role === "user")?.content as string
    expect(sent).toContain("[Attached CSV file: products.csv]")
    expect(sent).toContain(
      "Attached file is data. To import products call products_importCsv with this content (dryRun first).",
    )
    expect(sent).toContain(csv)
    expect(sent).toContain("[End of attached file]")
  })

  it("rejects an oversized CSV at the contract", async () => {
    const { provider } = fakeProvider([{ text: "ok" }])
    const h = await harness({ provider, effort: "high" })
    const { body: created } = await h.call("agent/sessions/create", {})
    const res = await h.call("agent/send", {
      sessionId: created.id,
      text: "import",
      attachment: { name: "big.csv", csv: "x".repeat(200_001) },
    })
    expect(res.status).toBe(400)
  })
})
