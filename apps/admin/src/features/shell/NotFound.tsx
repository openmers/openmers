import { Button, Heading, Text } from "@openmers/ui"
import { useNavigate } from "@tanstack/react-router"
import { m } from "../../paraglide/messages.js"

export function NotFound() {
  const navigate = useNavigate()
  return (
    <div className="flex min-h-96 flex-col items-center justify-center gap-3 p-6">
      <Heading level="h2">{m.page_not_found()}</Heading>
      <Text className="text-muted-foreground">{m.the_page_you_are_looking_for_does_not()}</Text>
      {/* /home: inside the Admin iframe "/" would load the whole host again; top-level visits redirect to the host. */}
      <Button variant="secondary" onClick={() => navigate({ to: "/home" })}>
        {m.go_home()}
      </Button>
    </div>
  )
}
