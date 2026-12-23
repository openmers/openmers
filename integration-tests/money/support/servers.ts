import { type ChildProcess, execFileSync, spawn } from "node:child_process"
import { randomBytes } from "node:crypto"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { createServer } from "node:http"
import type { AddressInfo } from "node:net"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { startWorkerScript } from "../../../packages/test-utils/src/d1"
import type { Outside } from "./outside"

// The programs a merchant deploys, not the code they are built from: the bundled Node server as its
// own process on a SQLite file, and the bundled Worker in the Workers runtime on D1. Only their calls
// to other companies are answered here.

const API = join(import.meta.dirname, "../../../apps/api")

export type RunningShop = {
  url: string
  /** Lets queued jobs (e-mail) run now where nothing polls for them. */
  runJobs(): Promise<void>
  stop(): Promise<void>
}

/** Everything secret or optional; the same values must be reused to reopen a shop's database. */
export const newSettings = () => ({
  OPENMERS_AUTH_SECRET: randomBytes(24).toString("hex"),
  OPENMERS_KEK: randomBytes(24).toString("hex"),
  OPENMERS_RESEND_API_KEY: "re_test",
  OPENMERS_EMAIL_FROM: "shop@example.com",
})

function bundle(script: "build:node" | "build:worker") {
  execFileSync("pnpm", ["run", script], { cwd: API, stdio: "pipe" })
}

async function freePort(): Promise<number> {
  const server = createServer()
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  const { port } = server.address() as AddressInfo
  await new Promise((resolve) => server.close(resolve))
  return port
}

/** Real HTTP address that hands a request for `x-outside-url` to the fake outside world. */
async function outsideServer(outside: Outside) {
  const server = createServer(async (req, res) => {
    const chunks: Buffer[] = []
    for await (const chunk of req) chunks.push(chunk as Buffer)
    const headers = new Headers(req.headers as Record<string, string>)
    const answer = await outside.answer(
      new Request(headers.get("x-outside-url") ?? "", {
        method: req.method,
        headers,
        body: chunks.length > 0 ? Buffer.concat(chunks) : undefined,
      }),
    )
    res.writeHead(answer.status, { "content-type": "application/json" })
    res.end(await answer.text())
  })
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  return { port: (server.address() as AddressInfo).port, close: () => server.close() }
}

async function untilReady(url: string, child: ChildProcess, log: () => string) {
  for (let i = 0; i < 150; i++) {
    if (child.exitCode !== null) break
    const ready = await fetch(`${url}/healthz`).catch(() => null)
    if (ready?.ok) return
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error(`the server did not start:\n${log()}`)
}

export async function startNode(
  outside: Outside,
  settings = newSettings(),
  database?: string,
): Promise<RunningShop> {
  bundle("build:node")
  const dir = mkdtempSync(join(tmpdir(), "openmers-money-"))
  const world = await outsideServer(outside)
  const port = await freePort()
  const url = `http://127.0.0.1:${port}`
  const child = spawn(
    process.execPath,
    ["--import", join(import.meta.dirname, "redirectFetch.mjs"), "dist/server.js"],
    {
      cwd: API,
      env: {
        PATH: process.env.PATH,
        NODE_ENV: "production",
        ...settings,
        PORT: String(port),
        OPENMERS_DB: database ?? join(dir, "shop.sqlite"),
        OPENMERS_MIGRATIONS_DIR: "../../packages/db/migrations",
        OPENMERS_STORAGE_DIR: join(dir, "uploads"),
        OPENMERS_PUBLIC_URL: url,
        OUTSIDE_PORT: String(world.port),
      },
    },
  )
  let output = ""
  child.stdout.on("data", (data) => {
    output += data
  })
  child.stderr.on("data", (data) => {
    output += data
  })
  await untilReady(url, child, () => output.slice(-3000))
  return {
    url,
    // the server polls its own queue every second
    runJobs: async () => {},
    async stop() {
      const gone = new Promise((resolve) => child.once("exit", resolve))
      child.kill()
      await gone
      world.close()
      rmSync(dir, { recursive: true, force: true })
    },
  }
}

export async function startWorker(
  outside: Outside,
  settings = newSettings(),
  database?: string,
): Promise<RunningShop> {
  bundle("build:worker")
  const worker = await startWorkerScript({
    source: { scriptPath: join(API, "dist/worker.js") },
    bindings: { ...settings, OPENMERS_PUBLIC_URL: "http://shop.test" },
    database: database ? readFileSync(database) : undefined,
    outbound: (request) => outside.answer(request),
  })
  return { url: worker.url, runJobs: worker.cron, stop: worker.dispose }
}
