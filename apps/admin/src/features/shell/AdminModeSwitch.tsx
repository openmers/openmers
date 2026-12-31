import { Button } from "@openmers/ui"
import { useNavigate } from "@tanstack/react-router"
import { setAdminMode } from "../../lib/adminMode"
import { m } from "../../paraglide/messages.js"

/** Leads from the agent shell back to the plain admin; on a phone the Send button has that corner. */
export function AdminModeSwitch() {
  const navigate = useNavigate()
  return (
    <Button
      type="button"
      size="small"
      variant="secondary"
      className="fixed end-4 bottom-4 z-50 max-md:bottom-32"
      onClick={() => {
        setAdminMode("plain")
        void navigate({ to: "/home" })
      }}
    >
      {m.admin()}
    </Button>
  )
}
