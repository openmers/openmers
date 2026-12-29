import { cn, Text } from "@openmers/ui"
import { Link } from "@tanstack/react-router"
import { rowCardClass } from "../../components/LinkRows"
import { SettingsSection } from "../../components/SettingsPage"
import { m } from "../../paraglide/messages.js"
import { messageTitle } from "./ChannelField"
import type { useStarts } from "./starts"

const cardClass = cn(
  rowCardClass,
  "flex flex-col gap-1 p-4 text-start outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring",
)

/** Cards that open the page itself with what was chosen: own templates first, then the ready ones. */
export function StartGallery({
  starts: { ready, own = [] },
  to,
  group,
}: {
  starts: Pick<ReturnType<typeof useStarts>, "ready" | "own">
  to: "/campaigns/new" | "/message-templates/new"
  group?: string
}) {
  const card = (from: string, title: string, about: string) => (
    <Link key={from} to={to} search={{ from, ...(group ? { group } : {}) }} className={cardClass}>
      <Text size="small" weight="plus">
        {title}
      </Text>
      <Text size="small" className="text-muted-foreground">
        {about}
      </Text>
    </Link>
  )
  const grid = "grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
  return (
    <>
      {own.length > 0 ? (
        <SettingsSection title={m.tpl_own()}>
          <div className={grid}>{own.map((one) => card(one.id, one.name, messageTitle(one)))}</div>
        </SettingsSection>
      ) : null}
      <SettingsSection title={m.tpl_ready()}>
        <div className={grid}>
          {ready.map(({ id, label, description }) => card(id, label, description))}
        </div>
      </SettingsSection>
    </>
  )
}
