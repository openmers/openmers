// Writes down what the API promises, at each release: `pnpm api:shape`.
// `apiCompat.test.ts` then fails when a later change takes any of it away.
import { writeFileSync } from "node:fs"
import { gzipSync } from "node:zlib"
import { version } from "../packages/contract/package.json"
import { contract } from "../packages/contract/src"
import { apiShape } from "../packages/contract/src/compat/apiShape"

const file = `integration-tests/contract/fixtures/api-v${version}.json.gz`
// `wx`: what a release promised is never written again.
writeFileSync(file, gzipSync(JSON.stringify(apiShape(contract)), { level: 9 }), { flag: "wx" })
console.log(file)
