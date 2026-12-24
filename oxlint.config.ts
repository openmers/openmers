import effects from "eslint-plugin-react-you-might-not-need-an-effect"
import { defineConfig } from "oxlint"

// Only the rules about needless effects (apps/admin/REACT.md); Biome does all other linting.
export default defineConfig({
  ignorePatterns: ["**/routeTree.gen.ts", "**/paraglide/**"],
  plugins: [],
  categories: { correctness: "off" },
  jsPlugins: ["eslint-plugin-react-you-might-not-need-an-effect"],
  rules: { ...effects.configs.strict.rules },
})
