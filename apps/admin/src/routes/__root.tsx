import type { QueryClient } from "@tanstack/react-query"
import { createRootRouteWithContext, Outlet } from "@tanstack/react-router"
import { domAnimation, LazyMotion, MotionConfig } from "motion/react"
import { ErrorView } from "../features/shell/ErrorView"
import { NotFound } from "../features/shell/NotFound"

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  component: Root,
  notFoundComponent: NotFound,
  errorComponent: ErrorView,
})

function Root() {
  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user">
        <Outlet />
      </MotionConfig>
    </LazyMotion>
  )
}
