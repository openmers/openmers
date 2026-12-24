import "./style.css"
import { setReadableIssues } from "@openmers/contract"
import { setUiLanguage } from "@openmers/ui"
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { App } from "./App"
import { preloadScreens } from "./lib/preloadScreens"
import { serverLabel } from "./lib/serverText"
import { getLocale } from "./paraglide/runtime.js"
import { createAppRouter, createQueryClient } from "./router"

setReadableIssues(serverLabel)
setUiLanguage(getLocale())
const queryClient = createQueryClient()
const router = createAppRouter(queryClient)
const root = document.getElementById("app")
if (!root) throw new Error("missing #app element")

createRoot(root).render(
  <StrictMode>
    <App queryClient={queryClient} router={router} />
  </StrictMode>,
)

// After the first screen, so its own files and data come first.
const stop = router.subscribe("onResolved", ({ toLocation }) => {
  if (toLocation.pathname === "/login" || toLocation.pathname === "/setup") return
  stop()
  void preloadScreens(router)
})
