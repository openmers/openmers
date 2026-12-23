import { type ChildProcess, spawn } from "node:child_process"
import { randomUUID } from "node:crypto"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { createServer, request, type Server } from "node:http"
import type { Socket } from "node:net"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import type { CodeResult, CodeRun, CodeRunner } from "@openmers/core"
import { answerStore, CODE_TIMEOUT_MS, loadedCode, stopped } from "../code/loadedCode"
import { CODE_HOST_CONFIG, CODE_HOST_SOURCE } from "./codeHost"

export type NodeCodeRunnerOptions = {
  /** Path of the `workerd` program. */
  workerd: string
  /**
   * `workerd` alone is not a safe wall around hostile code. "bwrap" starts it with no network, no view of the
   * shop's files and no variables; use "none" only where a container already gives that.
   */
  sandbox: "bwrap" | "none"
}

type Host = { child: ChildProcess; ready: Promise<void>; gone: Promise<void> }

const START_MS = 10_000
/** A process that is not stuck in a loop answers well within this. */
const ANSWER_MS = 500

function command(opts: NodeCodeRunnerOptions, dir: string): [string, string[]] {
  const serve = ["serve", "config.capnp", "--experimental"]
  if (opts.sandbox === "none") return [opts.workerd, serve]
  const system = ["/usr", "/lib", "/lib64", "/bin"].flatMap((p) => ["--ro-bind-try", p, p])
  const program = dirname(opts.workerd)
  const own = [
    "--ro-bind",
    program,
    "/opt/workerd",
    "--bind",
    dir,
    "/run/code",
    "--chdir",
    "/run/code",
  ]
  const fresh = [
    "--proc",
    "/proc",
    "--dev",
    "/dev",
    "--unshare-all",
    "--die-with-parent",
    "--new-session",
  ]
  const name = opts.workerd.slice(program.length + 1)
  return ["bwrap", [...system, ...own, ...fresh, "--clearenv", `/opt/workerd/${name}`, ...serve]]
}

function post(socketPath: string, method: string, body = ""): Promise<string> {
  return new Promise((resolve, reject) => {
    const req = request({ socketPath, method, path: "/" }, (res) => {
      let text = ""
      res.setEncoding("utf8")
      res.on("data", (part) => {
        text += part
      })
      res.on("end", () => resolve(text))
      res.on("error", reject)
    })
    req.on("error", reject)
    req.end(body)
  })
}

/** Runs loaded code in one `workerd` process, started on first use. Code that keeps it busy past its time ends it. */
export function nodeCodeRunner(opts: NodeCodeRunnerOptions): CodeRunner & { close(): void } {
  const runs = new Map<string, CodeRun>()
  const dir = mkdtempSync(join(tmpdir(), "openmers-code-"))
  let store: Server | undefined
  let host: Host | undefined
  /** While it is unclear whether the process is stuck, new runs wait. */
  let checking = Promise.resolve()
  writeFileSync(join(dir, "config.capnp"), CODE_HOST_CONFIG)
  writeFileSync(join(dir, "host.js"), CODE_HOST_SOURCE)

  async function answer(body: string): Promise<string> {
    const asked = JSON.parse(body) as { run: string; path: string; input: string }
    const run = runs.get(asked.run)
    return run ? answerStore(run, asked.path, asked.input) : JSON.stringify({ error: "run ended" })
  }

  async function listen(): Promise<void> {
    if (store) return
    store = createServer(async (req, res) => {
      let body = ""
      for await (const part of req) body += part
      res.end(await answer(body))
    })
    const server = store
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject).listen(join(dir, "store.sock"), resolve)
    })
    server.unref()
  }

  function start(): Host {
    rmSync(join(dir, "in.sock"), { force: true })
    const [program, args] = command(opts, dir)
    const child = spawn(program, args, { cwd: dir, env: {}, stdio: ["ignore", "ignore", "pipe"] })
    child.unref()
    // why it did not start: a missing program, or a server that forbids the wall
    let reason = ""
    const heard = child.stderr as Socket
    heard.on("data", (part) => {
      if (reason.length < 300) reason += part
    })
    heard.unref()
    const started: Host = {
      child,
      gone: new Promise((resolve) => {
        child
          .once("exit", () => resolve())
          .once("error", (error) => {
            reason ||= error.message
            resolve()
          })
      }),
      ready: Promise.resolve(),
    }
    let over = false
    started.gone.then(() => {
      over = true
      if (host === started) host = undefined
    })
    started.ready = (async () => {
      for (const until = Date.now() + START_MS; Date.now() < until && !over; ) {
        const up = await post(join(dir, "in.sock"), "GET").catch(() => "")
        if (up === "ready") return
        await new Promise((resolve) => setTimeout(resolve, 20))
      }
      stop(started)
      // its last words can come after its end
      await new Promise((resolve) => setTimeout(resolve, 50))
      throw new Error(
        `the code runner did not start: ${reason.trim().slice(0, 300) || "no answer"}`,
      )
    })()
    return started
  }

  function stop(target: Host): void {
    if (host === target) host = undefined
    target.child.kill("SIGKILL")
  }

  /**
   * All runs share the process, so ending it fails the others too, a checkout rule among them. Code that
   * only waits is left behind: its run is over, so the shop answers it nothing more.
   */
  async function stopIfBusy(target: Host): Promise<void> {
    const wait = new Promise<string>((resolve) => setTimeout(resolve, ANSWER_MS, ""))
    const up = await Promise.race([post(join(dir, "in.sock"), "GET").catch(() => ""), wait])
    if (up !== "ready") stop(target)
  }

  return {
    async run(run) {
      const code = loadedCode(run)
      const id = randomUUID()
      const timeoutMs = run.timeoutMs ?? CODE_TIMEOUT_MS
      let timer: ReturnType<typeof setTimeout> | undefined
      try {
        await listen()
        await checking
        host ??= start()
        const used = host
        await used.ready
        runs.set(id, run)
        const late = new Promise<CodeResult>((resolve) => {
          timer = setTimeout(() => {
            checking = stopIfBusy(used)
            resolve(stopped("TIMEOUT", `stopped after ${timeoutMs} ms`))
          }, timeoutMs)
        })
        const body = JSON.stringify({ run: id, code, input: JSON.stringify(run.input ?? null) })
        const done = post(join(dir, "in.sock"), "POST", body).then(
          (t) => JSON.parse(t) as CodeResult,
        )
        // A broken connection means the process is gone (or was stopped): the next run needs a new one.
        done.catch(() => stop(used))
        return await Promise.race([done, late])
      } catch (error) {
        return stopped("UNAVAILABLE", error instanceof Error ? error.message : "the code stopped")
      } finally {
        clearTimeout(timer)
        runs.delete(id)
      }
    },
    close() {
      if (host) stop(host)
      store?.close()
      rmSync(dir, { recursive: true, force: true })
    },
  }
}
