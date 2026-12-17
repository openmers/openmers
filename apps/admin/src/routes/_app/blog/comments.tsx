import { createFileRoute } from "@tanstack/react-router"
import { BlogCommentsPage } from "../../../features/blog/BlogCommentsPage"

export const Route = createFileRoute("/_app/blog/comments")({ component: BlogCommentsPage })
