import { defineConfig } from "blume"
import { openapi } from "blume/reference"

const tab = (en: string, tr: string, path: string) => ({ label: { en, tr }, path })

export default defineConfig({
  title: "Openmers Docs",
  description: "How to install, run and extend Openmers, the open-source commerce platform.",
  logo: { image: "/logo.svg", text: "Openmers", href: "/" },
  content: { root: "docs" },
  github: { owner: "openmers", repo: "openmers", branch: "main", dir: "apps/docs" },
  i18n: {
    defaultLocale: "en",
    locales: [
      { code: "en", label: "English" },
      { code: "tr", label: "Türkçe" },
    ],
  },
  // Written by `pnpm docs:reference` from the API's own schemas.
  reference: [openapi({ route: "/reference/catalog", spec: "./openapi.json" })],
  navigation: {
    sidebar: { display: "group" },
  },
  // The answers would go nowhere: the site has no analytics.
  feedback: false,
  theme: { accent: { light: "#1f6feb", dark: "#6ea8fe" }, radius: "md", mode: "system" },
  footer: {
    links: [{ label: "GitHub", href: "https://github.com/openmers/openmers" }],
  },
  deployment: { site: "https://docs.openmers.com" },
})
