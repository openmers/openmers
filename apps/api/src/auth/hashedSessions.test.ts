import { describe, expect, it } from "vitest"
import { hashSessionToken, withHashedSessionTokens } from "./hashedSessions"

type Call = { method: string; arg: Record<string, unknown> }
type Fake = Parameters<typeof withHashedSessionTokens>[0]

/** In-memory adapter that records every call and stores rows as given. */
function fakeAdapter(calls: Call[], rows: Record<string, unknown>[] = []) {
  const record = (method: string) => async (arg: Record<string, unknown>) => {
    calls.push({ method, arg })
    if (method === "create") return { id: 1, ...(arg.data as object) }
    if (method === "findMany") return rows
    if (method === "count") return rows.length
    return rows[0] ?? null
  }
  const methods = ["create", "findOne", "findMany", "count", "update", "updateMany", "delete"]
  const more = ["deleteMany", "consumeOne", "incrementOne"]
  return Object.fromEntries([...methods, ...more].map((m) => [m, record(m)])) as unknown as Fake
}

describe("withHashedSessionTokens", () => {
  it("stores only the token hash on create and returns the plain token", async () => {
    const calls: Call[] = []
    const a = withHashedSessionTokens(fakeAdapter(calls))
    const hash = await hashSessionToken("tok")
    const row = await a.create({ model: "session", data: { token: "tok", userId: "u1" } })
    expect(calls[0]?.arg.data).toEqual({ token: hash, userId: "u1" })
    expect(hash).not.toBe("tok")
    expect(row).toEqual({ id: 1, token: "tok", userId: "u1" })
  })

  it("hashes only the token field in where clauses and restores the token on read", async () => {
    const calls: Call[] = []
    const hash = await hashSessionToken("tok")
    const a = withHashedSessionTokens(fakeAdapter(calls, [{ id: 1, token: hash, userId: "u1" }]))
    const where = [
      { field: "token", value: "tok" },
      { field: "userId", value: "u1" },
    ]
    expect(await a.findOne({ model: "adminSessions", where })).toEqual({
      id: 1,
      token: "tok",
      userId: "u1",
    })
    expect(calls[0]?.arg.where).toEqual([
      { field: "token", value: hash },
      { field: "userId", value: "u1" },
    ])
    const inList = [{ field: "token", operator: "in" as const, value: ["tok", "other"] }]
    await a.findMany({ model: "session", where: inList })
    expect(calls[1]?.arg.where).toEqual([
      {
        ...inList[0],
        value: [hash, await hashSessionToken("other")],
      },
    ])
  })

  it("hashes a token set by update and leaves an unknown hash as stored", async () => {
    const calls: Call[] = []
    const a = withHashedSessionTokens(fakeAdapter(calls, [{ id: 1, token: "unrelated" }]))
    await a.update({ model: "session", where: [{ field: "id", value: 1 }], update: { token: "n" } })
    expect(calls[0]?.arg.update).toEqual({ token: await hashSessionToken("n") })
    expect(await a.findOne({ model: "session", where: [{ field: "id", value: 1 }] })).toEqual({
      id: 1,
      token: "unrelated",
    })
  })

  it("passes non-session models through untouched", async () => {
    const calls: Call[] = []
    const a = withHashedSessionTokens(fakeAdapter(calls))
    await a.create({ model: "verification", data: { token: "tok" } })
    await a.findOne({ model: "user", where: [{ field: "token", value: "tok" }] })
    await a.deleteMany({ model: "account", where: [{ field: "token", value: "tok" }] })
    expect(calls.map((c) => c.arg.data ?? c.arg.where)).toEqual([
      { token: "tok" },
      [{ field: "token", value: "tok" }],
      [{ field: "token", value: "tok" }],
    ])
  })

  it("wraps the in-transaction adapter too", async () => {
    const outer: Call[] = []
    const inner: Call[] = []
    const base = fakeAdapter(outer)
    const trx = fakeAdapter(inner)
    const a = withHashedSessionTokens({ ...base, transaction: async (cb) => cb(trx as never) })
    await a.transaction?.(async (t) => t.create({ model: "session", data: { token: "tok" } }))
    expect(outer).toEqual([])
    expect(inner[0]?.arg.data).toEqual({ token: await hashSessionToken("tok") })
  })
})
