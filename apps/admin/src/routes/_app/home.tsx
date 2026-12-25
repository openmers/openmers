import { createFileRoute } from "@tanstack/react-router"
import { Home } from "../../features/home/Home"

// `/` belongs to the chat host; the admin's own home screen lives at `/home`.
export const Route = createFileRoute("/_app/home")({ component: Home })
