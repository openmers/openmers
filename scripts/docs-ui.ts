import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { LANGS, type Page, type Put } from "./docs-code"
import { codeBlock, type Declared, exportsOf, privateOf, prose } from "./docs-declarations"
import { SHOP_UI, UI } from "./docs-ui-texts"

// A page for each component, from its declarations and the example in `playground/docs`; `docs-reference.ts` runs it.
// `pnpm docs:components` takes the pictures of the same examples.

const root = join(import.meta.dirname, "..")

const KITS = [
  {
    id: "ui",
    package: "@openmers/ui",
    texts: UI,
    index: "index.d.ts",
    title: ["Admin components", "Panel bileşenleri"],
    about: [
      "The admin and the admin pages of apps are built from `@openmers/ui`. Colors, spacing, dark mode and right-to-left languages come with it. How a page is put together stands in [Admin pages](/develop/admin-pages) and [Forms](/develop/admin-forms).\n\nAn app may import from `@openmers/ui` without installing it: the admin gives it the same copy it uses itself.",
      "Panel ve uygulamaların panel sayfaları `@openmers/ui` ile yapılır. Renkler, boşluklar, koyu görünüm ve sağdan sola yazılan diller hazır gelir. Sayfanın nasıl kurulduğu [Panel sayfaları](/develop/admin-pages) ve [Formlar](/develop/admin-forms) sayfalarında.\n\nUygulama `@openmers/ui` paketini kurmadan içe aktarabilir. Panel kendi kullandığı kopyanın aynısını verir.",
    ],
  },
  {
    id: "shop-ui",
    package: "@openmers/shop-ui",
    texts: SHOP_UI,
    index: "",
    title: ["Storefront components", "Vitrin bileşenleri"],
    about: [
      "The storefront and what apps show in the shop are built from `@openmers/shop-ui`. These are [shadcn/ui](https://ui.shadcn.com) components that take the colors, corners and fonts of the theme. How the theme sets them stands in [Themes](/develop/themes), and how an app shows something in the shop in [Storefront apps](/develop/storefront-apps).",
      "Vitrin ve uygulamaların mağazada gösterdikleri `@openmers/shop-ui` ile yapılır. Bunlar temanın renklerini, köşelerini ve yazı tiplerini alan [shadcn/ui](https://ui.shadcn.com) bileşenleridir. Temanın bunları nasıl belirlediği [Temalar](/develop/themes) sayfasında, uygulamanın mağazada nasıl göründüğü [Vitrin uygulamaları](/develop/storefront-apps) sayfasında.",
    ],
  },
] as const

const words = (name: string) => name.replaceAll("-", " ").replace(/^./, (c) => c.toUpperCase())

/** The signature with the types that only its own file knows written out. */
function open({ from, code, kind }: Declared) {
  const own = privateOf(from)
  let text = code
  for (let round = 0; round < 3; round++) {
    for (const [name, one] of own) {
      if (one.kind === "type" && one.code.startsWith("type ")) {
        const value = one.code.replace(/^type [^=]+= ?/, "").replace(/;$/, "")
        text = text.replace(new RegExp(`\\b${name}\\b(?!<)`, "g"), () => value)
      }
    }
  }
  if (kind === "function")
    text = text.replace(/^function ([\w$]+(?:<.*?>)?)\(\{[^}]*\}(\??): /gm, "function $1(props$2: ")
  return text
    .replace(/keyof typeof ([A-Z_]+)/g, (whole, name) => {
      const keys = exportsOf(from).get(name)?.code ?? own.get(name)?.code
      const found = [...(keys ?? "").matchAll(/^ {4}readonly "?([\w-]+)"?:/gm)]
      return found.length ? found.map(([, key]) => JSON.stringify(key)).join(" | ") : whole
    })
    .replaceAll("React.", "")
    .replace(/ & import\("class-variance-authority\/types"\)\.ClassProp/g, "")
}

export function componentPages(put: Put, page: Page, problems: string[], dir: string) {
  for (const kit of KITS) {
    const folder = join(dir, kit.id, "src/components")
    const names = readdirSync(folder)
      .filter((file) => !file.includes(".test.") && !file.startsWith("__"))
      .map((file) => file.replace(".d.ts", ""))
      .sort()
    for (const name of names) {
      const file = join(folder, kit.index ? `${name}/${kit.index}` : `${name}.d.ts`)
      const sample = join(root, "packages", kit.id, "playground/docs", `${name}.tsx`)
      const picture = `/components/${kit.id}-${name}.webp`
      if (!kit.texts[name]) problems.push(`scripts/docs-ui-texts.ts: no line for ${name}`)
      if (!existsSync(sample))
        problems.push(`packages/${kit.id}/playground/docs/${name}.tsx is missing`)
      if (!existsSync(join(root, "apps/docs/public", picture)))
        problems.push(`apps/docs/public${picture} is missing: run pnpm docs:components ${name}`)
      const example = existsSync(sample) ? readFileSync(sample, "utf8").trimEnd() : ""
      const all = [...exportsOf(file).values()]
      const own = (one: Declared) => /^[A-Z]/.test(one.name) && one.kind !== "type"
      const parts = [...all.filter(own), ...all.filter((one) => !own(one))]
      const [en = "", tr = ""] = (kit.texts[name] ?? "").split(" | ")
      for (const { home, say } of LANGS) {
        const list = parts.map((one) =>
          [`### ${one.name}`, prose(one.doc), codeBlock(open(one))].filter(Boolean).join("\n\n"),
        )
        const body = [
          `![${words(name)}](${picture})`,
          `## ${say("Example", "Örnek")}`,
          codeBlock(example, "tsx"),
          `## ${say("Parts and props", "Parçalar ve özellikler")}`,
          ...list,
        ]
        put(
          `${home}/reference/(${kit.id})/${kit.id}-${name}.mdx`,
          page(words(name), words(name), say(en, tr).replaceAll("`", ""), body.join("\n\n")),
        )
      }
    }
    for (const { home, say } of LANGS) {
      const rows = names.map((name) => {
        const [en = "", tr = ""] = (kit.texts[name] ?? "").split(" | ")
        return `| [${words(name)}](/reference/${kit.id}-${name}) | ${say(en, tr)} |`
      })
      put(
        `${home}/reference/(${kit.id})/${kit.id}.mdx`,
        page(
          say("Overview", "Genel bakış"),
          say(`${kit.title[0]}: ${kit.package}`, `${kit.title[1]}: ${kit.package}`),
          say(
            `All ${names.length} components of ${kit.package} with a picture, an example and their props.`,
            `${kit.package} paketinin ${names.length} bileşeni, görseli, örneği ve özellikleriyle.`,
          ),
          `${say(kit.about[0], kit.about[1])}\n\n${say(
            '`ComponentProps<"button">` in a signature means that everything a plain `<button>` takes is taken as well, such as `onClick`, `disabled` or `className`.',
            'İmzadaki `ComponentProps<"button">`, düz bir `<button>` öğesinin aldığı `onClick`, `disabled` ve `className` gibi her şeyin de verilebileceğini söyler.',
          )}\n\n| ${say("Component | What it is for", "Bileşen | Ne işe yarar")} |\n| --- | --- |\n${rows.join("\n")}`,
        ),
      )
    }
  }
}
