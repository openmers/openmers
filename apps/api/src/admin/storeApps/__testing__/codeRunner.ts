import { createRequire } from "node:module"
import { nodeCodeRunner } from "../../../platform/node/codeRunner"

// `workerd` comes with miniflare, which only the tests install.
const inMiniflare = createRequire(
  createRequire(createRequire(import.meta.url).resolve("@openmers/test-utils")).resolve(
    "miniflare",
  ),
)

/** The real runner; whoever opens it calls `close()`. */
export const testCodeRunner = () =>
  nodeCodeRunner({
    workerd: (inMiniflare("workerd") as { default: string }).default,
    sandbox: "none",
  })
