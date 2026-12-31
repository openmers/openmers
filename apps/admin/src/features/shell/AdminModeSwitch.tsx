import { useStore } from "@nanostores/react"
import { Button, cn } from "@openmers/ui"
import { useNavigate } from "@tanstack/react-router"
import { type AdminMode, setAdminMode } from "../../lib/adminMode"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { $sideChat, openSideChat } from "../builder/sideChatState"

/**
 * Bottom right: opens the chat beside the plain admin, or leads back from the agent shell. Hidden inside
 * the embedded frame, while that chat is open and from admins who may not use the agent.
 */
export function AdminModeSwitch({
  mode,
  embedded = false,
}: {
  mode: AdminMode
  embedded?: boolean
}) {
  const navigate = useNavigate()
  const { can } = usePermissions()
  const { open } = useStore($sideChat)
  if (embedded || (mode === "plain" && (open || !can("agent:use")))) return null

  function toggle() {
    if (mode === "plain") return openSideChat()
    setAdminMode("plain")
    void navigate({ to: "/home" })
  }

  return (
    <Button
      type="button"
      size="small"
      variant="secondary"
      className={cn(
        "fixed end-4 bottom-4 z-50",
        // on a phone the chat's Send button sits in that corner
        mode === "agent" && "max-md:bottom-32",
      )}
      onClick={toggle}
    >
      {mode === "plain" ? m.agent() : m.admin()}
    </Button>
  )
}
