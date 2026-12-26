import react from "@vitejs/plugin-react"
import { defineConfig } from "vitest/config"
import { appAlias } from "./templates/vitest.app.config.ts"

// Birim testleri dosyanın yanında (*.test.ts). Entegrasyon testleri integration-tests/ altında kendi yapılandırmasıyla.
// `packages/ui` React components are tested in jsdom; other packages stay in Node.
export default defineConfig({
  test: {
    projects: [
      // Small apps, each in a real shop: the starter and the examples.
      {
        resolve: { alias: appAlias },
        test: {
          name: "apps",
          testTimeout: 20_000,
          include: ["{templates/*,apps/admin/src/storeAppExamples/*}/tests/**/*.test.ts"],
        },
      },
      {
        test: {
          name: "unit",
          include: ["packages/**/*.test.ts", "apps/**/*.test.ts"],
          exclude: [
            "packages/ui/**",
            "packages/app-view/**",
            "apps/admin/**",
            "**/node_modules/**",
            "**/dist/**",
          ],
        },
      },
      // Sözleşme testleri gerçek migration'lı SQLite'ta koşar (Node); `unit` yalnız packages/ ve apps/ tarar.
      {
        test: {
          name: "contract",
          include: ["integration-tests/contract/__tests__/**/*.test.ts"],
        },
      },
      // HTTP'siz feature entegrasyon testleri: gerçek SQLite + migration'lar (Node).
      {
        test: {
          name: "core",
          include: ["integration-tests/core/__tests__/**/*.test.ts"],
        },
      },
      // Concurrent writers on a file database (two connections): exactly one winner.
      {
        test: {
          name: "race",
          include: ["integration-tests/race/__tests__/**/*.test.ts"],
        },
      },
      // The money path end to end, on the built Node server and the built Worker (own processes).
      {
        test: {
          name: "money",
          include: ["integration-tests/money/__tests__/**/*.test.ts"],
          globalSetup: ["integration-tests/money/support/build.ts"],
          testTimeout: 60_000,
          hookTimeout: 120_000,
        },
      },
      // Views of apps in the shop: the page's side and the app's side together.
      {
        plugins: [react()],
        test: {
          name: "app-view",
          environment: "jsdom",
          include: ["packages/app-view/**/*.test.{ts,tsx}"],
        },
      },
      {
        plugins: [react()],
        test: {
          name: "ui",
          environment: "jsdom",
          include: ["packages/ui/**/*.test.{ts,tsx}"],
          setupFiles: ["packages/ui/src/test/setup.ts"],
        },
      },
      // Admin SPA: jsdom, fetch mocked at the HTTP boundary (no API, no DB).
      {
        plugins: [react()],
        test: {
          name: "admin",
          environment: "jsdom",
          // Full-app renders pass 5s on a loaded machine when the whole suite runs in parallel.
          testTimeout: 20_000,
          include: ["apps/admin/**/*.test.{ts,tsx}"],
          exclude: ["**/node_modules/**", "**/dist/**", "apps/admin/src/storeAppExamples/**"],
          setupFiles: ["apps/admin/src/test/setup.ts"],
        },
      },
    ],
  },
})
