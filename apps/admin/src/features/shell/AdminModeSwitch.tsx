import { Button, cn } from "@openmers/ui"
import { useNavigate } from "@tanstack/react-router"
import { type AdminMode, setAdminMode } from "../../lib/adminMode"

/** Bottom-right switch between the plain admin and the agent shell; hidden inside the embedded frame. */
export function AdminModeSwitch({
  mode,
  embedded = false,
}: {
  mode: AdminMode
  embedded?: boolean
}) {
  const navigate = useNavigate()
  if (embedded) return null

  function toggle() {
    const next: AdminMode = mode === "plain" ? "agent" : "plain"
    setAdminMode(next)
    void navigate({ to: next === "agent" ? "/" : "/home" })
  }

  return (
    <Button
      type="button"
      size="small"
      variant="secondary"
      className={cn(
        "fixed right-4 bottom-4 z-50 rounded-full shadow-elevation-card-rest",
        // on a phone the chat's Send button sits in that corner
        mode === "agent" && "max-md:bottom-32",
      )}
      onClick={toggle}
    >
      {mode === "plain" ? "Agent" : "Admin"}
    </Button>
  )
}
