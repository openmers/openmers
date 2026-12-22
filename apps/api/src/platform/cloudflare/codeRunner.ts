import type { CodeResult, CodeRunner } from "@openmers/core"
import {
  answerStore,
  CODE_COMPATIBILITY_DATE,
  CODE_TIMEOUT_MS,
  loadedCode,
  stopped,
} from "../code/loadedCode"

type LoadedEntry = {
  run(input: string, call: (path: string, input: string) => Promise<string>): Promise<string>
}

/** The Worker Loader binding (Workers Paid). */
export type WorkerLoaderBinding = {
  get(
    id: string,
    code: () => {
      compatibilityDate: string
      mainModule: string
      modules: Record<string, string>
      env: Record<string, never>
      globalOutbound: null
    },
  ): { getEntrypoint(name?: string, options?: { limits?: { cpuMs: number } }): LoadedEntry }
}

/** Loaded code gets no bindings and no network; `store` is the one function handed to it. */
export function workerCodeRunner(loader: WorkerLoaderBinding): CodeRunner {
  return {
    async run(run) {
      const { id, mainModule, modules } = loadedCode(run)
      const timeoutMs = run.timeoutMs ?? CODE_TIMEOUT_MS
      const started = Date.now()
      const worker = loader.get(id, () => ({
        compatibilityDate: CODE_COMPATIBILITY_DATE,
        mainModule,
        modules,
        env: {},
        globalOutbound: null,
      }))
      let timer: ReturnType<typeof setTimeout> | undefined
      const late = new Promise<CodeResult>((resolve) => {
        timer = setTimeout(
          () => resolve(stopped("TIMEOUT", `stopped after ${timeoutMs} ms`)),
          timeoutMs,
        )
      })
      try {
        // The CPU limit ends a busy loop, which the timer alone would leave running.
        const answer = worker
          .getEntrypoint(undefined, { limits: { cpuMs: timeoutMs } })
          .run(JSON.stringify(run.input ?? null), (path, input) => answerStore(run, path, input))
          .then((text) => JSON.parse(text) as CodeResult)
        return await Promise.race([answer, late])
      } catch (error) {
        const message = error instanceof Error ? error.message : "the code stopped"
        const late = Date.now() - started >= timeoutMs || /CPU time limit/i.test(message)
        return stopped(late ? "TIMEOUT" : "UNAVAILABLE", message)
      } finally {
        clearTimeout(timer)
      }
    },
  }
}
