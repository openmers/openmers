// Runs code that was written for one shop (an agent's small app), apart from the shop's own process.
// Optional: absent when the target cannot isolate code; the feature that needs it is then off.

/** The only way out of the code: calls the shop as the app, so the caller checks the app's permissions. */
export type CodeStore = (path: string, input: unknown) => Promise<unknown>

export type CodeRun = {
  /** Keeps two apps with the same code apart in memory. */
  app: string
  /** File name to JavaScript source; imports between them are relative. */
  modules: Readonly<Record<string, string>>
  /** The module whose default export runs: `(input, { store, log }) => output`. */
  entry: string
  input: unknown
  store: CodeStore
  timeoutMs?: number
}

export type CodeResult =
  | { ok: true; output: unknown; logs: string[] }
  /** `FAILED`: the code threw. `TIMEOUT`: stopped. `UNAVAILABLE`: it never got to answer; may be retried. */
  | { ok: false; error: "FAILED" | "TIMEOUT" | "UNAVAILABLE"; message: string; logs: string[] }

export type CodeRunner = { run(run: CodeRun): Promise<CodeResult> }
