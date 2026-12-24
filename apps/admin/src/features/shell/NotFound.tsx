import { buttonVariants, Heading, Text } from "@openmers/ui"
import { Link } from "@tanstack/react-router"
import { m } from "../../paraglide/messages.js"

export function NotFound() {
  return (
    <div className="flex min-h-96 flex-col items-center justify-center gap-3 p-6">
      <Heading level="h2">{m.page_not_found()}</Heading>
      <Text className="text-muted-foreground">{m.the_page_you_are_looking_for_does_not()}</Text>
      {/* /home: inside the Admin iframe "/" would load the whole host again; top-level visits redirect to the host. */}
      <Link to="/home" className={buttonVariants({ variant: "secondary" })}>
        {m.go_home()}
      </Link>
    </div>
  )
}
