import { afterAll, afterEach, describe, expect, it } from "vitest"
import { testCodeRunner } from "./__testing__/codeRunner"
import { liveExample } from "./__testing__/liveExample"

const codeRunner = testCodeRunner()
afterAll(() => codeRunner.close())
const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})
const live = (key: "cart-share") => liveExample(key, codeRunner, closers)

describe("share cart", () => {
  it("makes one link per cart, counts what came of it and refuses anything odd", async () => {
    const h = await live("cart-share")
    const [jane, eve] = [h.visitor(h.client()), h.visitor(h.client())]
    const lines = [
      { variant: "var_a", quantity: 2 },
      { variant: "var_b", quantity: 1 },
    ]
    const { code } = (await jane("share", { lines })).output as { code: string }
    expect(code).toMatch(/^[\w-]{12}$/)
    expect((await jane("share", { lines: lines.toReversed() })).output).toEqual({ code })
    expect((await eve("opened", { code })).output).toEqual(lines)
    expect((await eve("opened", { code: "x".repeat(12) })).output).toBeNull()
    await Promise.all([eve("taken", { code }), jane("taken", { code })])
    expect(await h.admin("links")).toMatchObject({
      totals: { links: 1, opened: 1, taken: 2 },
      newest: [{ code, items: 2, pieces: 3 }],
    })
    for (const bad of [
      null,
      [],
      [{ variant: "<b>", quantity: 1 }],
      [{ ...lines[0], quantity: -1 }],
    ]) {
      expect((await jane("share", { lines: bad })).ok).toBe(false)
    }
    expect((await jane("links").catch(() => ({ ok: false }))).ok).not.toBe(true)
  })

  it("keeps how the button looks", async () => {
    const h = await live("cart-share")
    const look = { text: "Send", style: "outline", color: "#25d366" }
    await h.admin("save", look)
    expect((await h.visitor(h.client())("look")).output).toEqual(look)
    await expect(h.admin("save", { ...look, color: "red" })).rejects.toThrow("Unknown color")
  })
})
