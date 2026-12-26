// `pnpm docs:reference`: writes the parts of the docs that the code already knows (agent tools,
// permissions, catalog API). `pnpm check:docs` (--check) fails when they are out of date, when a page has no
// Turkish version, when a screen of the admin has no page, when a picture of `pnpm docs:media` is missing or unused, or when a setting of `.env.example` is not described.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { appReference } from "../apps/api/src/admin/storeApps/guide"
import { restOpenApi, rpcAdminRoutes } from "../apps/api/src/rpc"
import { contract } from "../packages/contract/src"
import { type AnyProcedure, isProcedure } from "../packages/contract/src/shared/procedure"
import { allPermissions } from "../packages/core/src"
import { apiPages } from "./docs-api"
import { corePages, databasePages } from "./docs-code"
import { withDeclarations } from "./docs-declarations"
import { screenProblems } from "./docs-screens"
import { SKILL } from "./docs-skill"
import { componentPages } from "./docs-ui"

const site = join(import.meta.dirname, "../apps/docs")
const check = process.argv.includes("--check")
const problems: string[] = []

function put(path: string, text: string) {
  const file = join(site, path)
  if (existsSync(file) && readFileSync(file, "utf8") === text) return
  if (check) problems.push(`${path} is out of date: run pnpm docs:reference`)
  else {
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, text)
  }
}

type Tool = { name: string; area: string; risk: string; access: string; summary: string }
const tools: Tool[] = []
function collect(node: unknown, path: string[]) {
  if (isProcedure(node)) {
    const { agentTool, access } = node as AnyProcedure
    if (!agentTool) return
    const name = agentTool.name ?? path.join("_")
    tools.push({ ...agentTool, name, area: path[0] ?? "", access: access ?? "" })
  } else if (node && typeof node === "object") {
    for (const [key, child] of Object.entries(node)) collect(child, [...path, key])
  }
}
collect(contract.admin, [])

/** Text safe inside an MDX table cell. */
const cell = (text: string) =>
  text.replace(/[{}<>|]/g, (sign) => `&#${sign.charCodeAt(0)};`).replaceAll("\n", " ")
const page = (label: string, title: string, description: string, body: string) =>
  `---\ntitle: ${JSON.stringify(title)}\ndescription: ${JSON.stringify(description)}\nsidebar:\n  label: ${JSON.stringify(label)}\n---\n\n${body}\n`
const areaTitle = (area: string) =>
  area
    .replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`)
    .replace(/^./, (c) => c.toUpperCase())

function toolTables(head: string) {
  const areas = [...new Set(tools.map((tool) => tool.area))].sort()
  return areas
    .map((area) => {
      const rows = tools
        .filter((tool) => tool.area === area)
        .map((t) => `| \`${t.name}\` | ${t.risk} | \`${t.access}\` | ${cell(t.summary)} |`)
      return `## ${areaTitle(area)}\n\n${head}\n| --- | --- | --- | --- |\n${rows.join("\n")}`
    })
    .join("\n\n")
}

function permissionTable(head: string) {
  const byEntity = Map.groupBy([...allPermissions()].sort(), (code) => code.split(":")[0])
  const rows = [...byEntity].map(
    ([entity, codes]) => `| ${entity} | ${codes.map((code) => `\`${code}\``).join(", ")} |`,
  )
  return `${head}\n| --- | --- |\n${rows.join("\n")}`
}

put(
  "docs/reference/agent-tools.mdx",
  page(
    "Agent tools",
    "Which tools does the agent have?",
    "Every tool of the chat assistant and of outside agents over MCP, with its risk and the permission it needs.",
    `The [assistant](/agent) and [agents connected over MCP](/agent/mcp) work with these ${tools.length} tools. Tools marked \`read\` and \`write\` run at once. \`destructive\`, \`money\` and \`external\` ones wait for a person's approval.\n\n${toolTables("| Tool | Risk | Permission | What it does |")}`,
  ),
)
put(
  "docs/tr/reference/agent-tools.mdx",
  page(
    "Ajan araçları",
    "Ajanın hangi araçları var?",
    "Sohbet asistanının ve MCP ile bağlanan ajanların bütün araçları, risk türleri ve gereken yetkiler.",
    `[Asistan](/agent) ve [MCP ile bağlanan ajanlar](/agent/mcp) bu ${tools.length} araçla çalışır. \`read\` ve \`write\` türündekiler hemen çalışır. \`destructive\`, \`money\` ve \`external\` türündekiler bir kişinin onayını bekler. Açıklamalar modelin okuduğu metnin aynısıdır, bu yüzden İngilizcedir.\n\n${toolTables("| Araç | Risk | Yetki | Ne yapar |")}`,
  ),
)
put(
  "docs/reference/permissions.mdx",
  page(
    "Permissions",
    "Which permissions can a role or key have?",
    "The full list of permission codes used by roles, API keys and small apps.",
    `Roles, API keys and small apps are built from these codes. A code names a kind of record and what may be done with it. Create roles under **Settings → Roles**; see [Staff and security](/settings/access).\n\n${permissionTable("| Record | Codes |")}\n\n## Which permissions need care?\n\n- \`customers:read_pii\` shows full e-mails and phones.\n- \`secrets:write\` allows entering provider keys.\n- \`roles:write\` and \`admins:write\` allow giving rights to others.\n- \`agent:publish\` allows publishing what the assistant prepared.\n\nAn API key never uses the permissions for staff, roles, keys, the assistant or installing apps, even if it has them.`,
  ),
)
put(
  "docs/tr/reference/permissions.mdx",
  page(
    "Yetkiler",
    "Bir rolün veya anahtarın hangi yetkileri olabilir?",
    "Rollerin, API anahtarlarının ve küçük uygulamaların kullandığı yetki kodlarının tam listesi.",
    `Roller, API anahtarları ve küçük uygulamalar bu kodlardan oluşur. Kod, kaydın türünü ve onunla ne yapılabileceğini söyler. Rolleri **Ayarlar → Roller** altında oluşturursunuz. Ayrıntılar [Ekip ve güvenlik](/settings/access) sayfasında.\n\n${permissionTable("| Kayıt | Kodlar |")}\n\n## Hangi yetkilere dikkat etmeli?\n\n- \`customers:read_pii\` e-posta ve telefonları açık gösterir.\n- \`secrets:write\` sağlayıcı anahtarı girmeye izin verir.\n- \`roles:write\` ve \`admins:write\` başkalarına yetki vermeyi sağlar.\n- \`agent:publish\` asistanın hazırladıklarını yayınlamaya izin verir.\n\nBir API anahtarı ekip, rol, anahtar, asistan ve uygulama kurma yetkilerini taşısa bile kullanamaz.`,
  ),
)

apiPages(put, page, problems)
await databasePages(put, page, problems)
await withDeclarations(["core", "ui", "shop-ui"], async (dir) => {
  corePages(put, page, problems, dir)
  componentPages(put, page, problems, dir)
})

put("public/skills.md", `${SKILL}\n\n${appReference(rpcAdminRoutes)}\n`)

const document = restOpenApi()
const paths = Object.fromEntries(
  Object.entries(document.paths).map(([path, item]) => {
    const { get } = item as { get: object }
    const name = areaTitle(path.split("/").at(-1)?.replaceAll("-", " ") ?? "")
    return [path, { get: { ...get, tags: ["Endpoints"], summary: name } }]
  }),
)
const info = {
  ...document.info,
  title: "Catalog API",
  description: "Public, cacheable reads of a shop. They need no key.",
}
put("openapi.json", `${JSON.stringify({ ...document, info, paths }, null, 2)}\n`)

const pages = (dir: string): string[] =>
  readdirSync(join(site, "docs", dir), { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".mdx"))
    .map((file) => file.replaceAll("\\", "/"))
const turkish = new Set(pages("tr"))
const english = new Set(pages("").filter((file) => !file.startsWith("tr/")))
for (const file of english) if (!turkish.has(file)) problems.push(`docs/tr/${file} is missing`)
for (const file of turkish) if (!english.has(file)) problems.push(`docs/${file} is missing`)

for (const [lang, files] of [
  ["en", english],
  ["tr", turkish],
] as const) {
  const home = lang === "tr" ? "docs/tr" : "docs"
  const texts = [...files].map((file) => readFileSync(join(site, home, file), "utf8")).join("\n")
  const used = new Set(
    [...texts.matchAll(/media\/((?:en|tr)\/[\w-]+\.webp)/g)].map(([, name]) => name),
  )
  for (const name of used) {
    if (!name?.startsWith(`${lang}/`))
      problems.push(`${home}: shows ${name}, a picture in the other language`)
    if (!existsSync(join(site, "docs/media", name ?? "")))
      problems.push(`docs/media/${name} is missing`)
  }
  for (const file of readdirSync(join(site, "docs/media", lang))) {
    if (!used.has(`${lang}/${file}`))
      problems.push(`docs/media/${lang}/${file} is not shown on any page`)
  }
}

// The app that is built step by step is a real one, which `examples.test.ts` checks.
const lessons = {
  "packing-list": "develop/(build-apps)/first-app.mdx",
  app: "develop/(build-apps)/storefront-apps.mdx",
}
for (const [name, page] of Object.entries(lessons)) {
  const lesson = join(site, "../../templates", name)
  for (const file of readdirSync(lesson, { recursive: true, encoding: "utf8" })) {
    if (!/\.(json|tsx?)$/.test(file) || file === "tsconfig.json") continue
    const text = readFileSync(join(lesson, file), "utf8")
    for (const home of ["docs", "docs/tr"]) {
      // The start page shows some of these files as well.
      const start = readFileSync(join(site, home, "index.mdx"), "utf8")
      const shown = `title="${file.replaceAll("\\", "/")}"\n${text}\`\`\``
      if (name === "packing-list" && start.includes(`title="${file}"`) && !start.includes(shown))
        problems.push(`${home}/index.mdx: ${file} differs from templates/${name}`)
      if (!readFileSync(join(site, home, page), "utf8").includes(shown))
        problems.push(`${home}/${page}: ${file} differs from templates/${name}`)
    }
  }
}

problems.push(...screenProblems(join(site, "../..")))

const example = readFileSync(join(site, "../../.env.example"), "utf8")
for (const lang of ["", "tr/"]) {
  const file = join(site, `docs/${lang}reference/environment.mdx`)
  const text = existsSync(file) ? readFileSync(file, "utf8") : ""
  for (const [, name] of example.matchAll(/^([A-Z][A-Z0-9_]+)=/gm)) {
    if (!text.includes(`\`${name}\``))
      problems.push(`docs/${lang}reference/environment.mdx: ${name}`)
  }
}

if (problems.length > 0) {
  console.error(problems.join("\n"))
  if (check) process.exit(1)
}
