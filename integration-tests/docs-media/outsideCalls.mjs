// Loaded into the demo shop's server: a call over a pinned connection goes to the fake outside world too.
import { createRequire } from "node:module"
import { join } from "node:path"

const undici = createRequire(join(process.cwd(), "package.json"))("undici")
undici.fetch = (url, { dispatcher: _, ...init }) => globalThis.fetch(url, init)
