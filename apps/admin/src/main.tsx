import "./style.css"
import { setReadableIssues } from "@openmers/contract"
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { App } from "./App"
import { preloadScreens } from "./lib/preloadScreens"
import { createAppRouter, createQueryClient } from "./router"

setReadableIssues()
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
