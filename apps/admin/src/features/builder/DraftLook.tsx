import { Text } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { useCallback, useMemo, useRef } from "react"
import { rpc } from "../../lib/api"
import { m } from "../../paraglide/messages.js"
import { AppFrame } from "../storeApps/AppFrame"
import { useViewProps } from "../storeApps/useViewProps"

type Call = { callId: string; name: string; status: string; input: string }
const LOOK_TOOL = "storeApps_drafts_look"

type Wish = { id: string; press: string[]; view?: string }

function asked(input: string): Wish | null {
  try {
    const { id, press, view } = JSON.parse(input) as Partial<Record<keyof Wish, unknown>>
    const names = Array.isArray(press) ? press.filter((name) => typeof name === "string") : []
    return typeof id === "string"
      ? { id, press: names, view: typeof view === "string" ? view : undefined }
      : null
  } catch {
    return null
  }
}

/** While the agent waits to see a draft's page, shows it here and reports what it shows. */
export function DraftLook({ calls }: { calls: readonly Call[] }) {
  const call = calls.find(({ name, status }) => name === LOOK_TOOL && status === "running")
  return call ? <Look key={call.callId} input={call.input} /> : null
}

function Look({ input }: { input: string }) {
  const wish = useMemo(() => asked(input), [input])
  const target = useMemo(() => ({ draft: wish?.id ?? "" }), [wish])
  const props = useViewProps(wish?.view)
  const errors = useRef<string[]>([])
  const addError = useCallback((message: string) => {
    if (errors.current.length < 10) errors.current.push(message)
  }, [])
  const page = useQuery({
    ...rpc.admin.storeApps.page.queryOptions({ input: { target, view: wish?.view } }),
    enabled: wish !== null,
    gcTime: 0,
  })
  const revision = page.data?.revision
  const report = useCallback(
    (text: string) => {
      if (!wish || typeof revision !== "number") return
      const seen = { id: wish.id, revision, text, errors: errors.current }
      // a lost report only makes the agent say that it saw nothing
      void rpc.admin.storeApps.drafts.seen(seen).catch(() => undefined)
    },
    [wish, revision],
  )
  if (!wish || !page.data || !props) return null
  return (
    <div className="flex h-96 shrink-0 flex-col gap-2">
      <Text size="small" className="text-muted-foreground">
        {m.the_agent_is_looking_at_the_page_it()}
      </Text>
      <AppFrame
        page={page.data}
        target={target}
        title={page.data.name}
        props={props}
        onError={addError}
        look={wish.press}
        onSeen={report}
      />
    </div>
  )
}
