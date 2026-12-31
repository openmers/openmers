import { useQueryClient } from "@tanstack/react-query"
import { useRouter } from "@tanstack/react-router"
import { useEffect } from "react"
import { $adminScreen } from "./adminScreen"
import { $agentChanges } from "./agentChanges"

const REFETCH_EVERY_MS = 5_000

/** Keeps the open screen in step with the agent beside it: opens what it opens, reads again what it changed. */
export function useFollowAgent() {
  const router = useRouter()
  const queryClient = useQueryClient()
  useEffect(
    () =>
      $adminScreen.listen((screen) => {
        if (screen) void router.navigate({ href: screen.path })
      }),
    [router],
  )
  useEffect(() => {
    let waiting: ReturnType<typeof setTimeout> | undefined
    let last = 0
    // it reports a step every second or two; one reading serves those in between
    const off = $agentChanges.listen(() => {
      waiting ??= setTimeout(
        () => {
          waiting = undefined
          last = Date.now()
          void queryClient.invalidateQueries({}, { cancelRefetch: false })
        },
        Math.max(0, last + REFETCH_EVERY_MS - Date.now()),
      )
    })
    return () => {
      off()
      clearTimeout(waiting)
    }
  }, [queryClient])
}
