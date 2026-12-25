import { createHash } from "node:crypto"
import type { CodeResult, CodeRun } from "@openmers/core"

/** Runtime version loaded code is written against; the same on both targets. */
export const CODE_COMPATIBILITY_DATE = "2026-12-01"
export const CODE_TIMEOUT_MS = 10_000

const MAIN = "openmers-main.js"
const NAME = /^[\w-]+(?:[./][\w-]+)*\.js$/

/** Wraps the app's module: errors and logs come back as data, and nothing but `store` leads outside. */
const mainSource = (entry: string) => `import { WorkerEntrypoint } from "cloudflare:workers"
import run from ${JSON.stringify(`./${entry}`)}
export default class extends WorkerEntrypoint {
  async run(input, call) {
    const logs = []
    const log = (...parts) => {
      if (logs.length < 100) logs.push(parts.map((p) => typeof p === "string" ? p : JSON.stringify(p)).join(" ").slice(0, 1000))
    }
    const store = async (path, value) => {
      const reply = JSON.parse(await call(String(path), JSON.stringify(value ?? null)))
      if (reply.error !== undefined) throw new Error(reply.error)
      return reply.value
    }
    try {
      const output = await run(JSON.parse(input), { store, log })
      return JSON.stringify({ ok: true, output: output ?? null, logs })
    } catch (error) {
      return JSON.stringify({ ok: false, error: "FAILED", message: String(error?.message ?? error).slice(0, 2000), logs })
    }
  }
}
`

export type LoadedCode = { id: string; mainModule: string; modules: Record<string, string> }

/** What a loader needs; the id names the exact code, so a changed file is never served from memory. */
export function loadedCode(run: Pick<CodeRun, "app" | "modules" | "entry">): LoadedCode {
  const names = Object.keys(run.modules).sort()
  const bad = names.find((name) => !NAME.test(name) || name === MAIN)
  if (bad !== undefined) throw new Error(`not a module name: ${bad}`)
  if (!names.includes(run.entry)) throw new Error(`no such module: ${run.entry}`)
  const modules = { ...run.modules, [MAIN]: mainSource(run.entry) }
  const text = JSON.stringify([run.app, MAIN, Object.entries(modules).sort()])
  return { id: createHash("sha256").update(text).digest("hex"), mainModule: MAIN, modules }
}

/** Answers one `store` call as text; a refusal reaches the code as an error it can catch. */
export async function answerStore(run: Pick<CodeRun, "store">, path: string, input: string) {
  try {
    return JSON.stringify({ value: (await run.store(path, JSON.parse(input))) ?? null })
  } catch (error) {
    return JSON.stringify({ error: error instanceof Error ? error.message : "call failed" })
  }
}

export const stopped = (error: "TIMEOUT" | "UNAVAILABLE", message: string): CodeResult => ({
  ok: false,
  error,
  message,
  logs: [],
})
