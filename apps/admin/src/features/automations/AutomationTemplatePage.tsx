import { Button, cn, Text } from "@openmers/ui"
import { Mail } from "@openmers/ui/icons"
import { useState } from "react"
import { rowCardClass } from "../../components/LinkRows"
import { SettingsPage } from "../../components/SettingsPage"
import type { rpc } from "../../lib/api"
import { m } from "../../paraglide/messages.js"
import { BlocksPreview } from "../messages/BlocksPreview"
import { usePageTitle } from "../shell/usePageTitle"
import { conditionText, TRIGGERS, waitText } from "./triggers"

type Template = Awaited<ReturnType<typeof rpc.admin.automations.templates>>["items"][number]

/** What a ready automation sends and when, before it is taken. */
export function AutomationTemplatePage({
  template,
  busy,
  onUse,
}: {
  template: Template
  busy: boolean
  onUse: () => void
}) {
  const { name, about, trigger, messages } = template
  usePageTitle(name, { label: m.aut_new(), to: "/automations/new" })
  const [shown, setShown] = useState(0)
  const message = messages[shown]
  return (
    <SettingsPage
      title={name}
      hint={about}
      wide
      action={
        <Button type="button" isLoading={busy} onClick={onUse}>
          {m.aut_use_template()}
        </Button>
      }
    >
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <div className="flex flex-col gap-3">
          <Text size="small" className="text-muted-foreground">
            {m.aut_starts_when({ trigger: TRIGGERS[trigger].label })}
          </Text>
          <ol className={rowCardClass}>
            {messages.map((one, index) => (
              <li key={one.subject} className="border-b border-border last:border-b-0">
                <button
                  type="button"
                  aria-pressed={index === shown}
                  onClick={() => setShown(index)}
                  className={cn(
                    "flex w-full items-start gap-3 px-4 py-3 text-start hover:bg-muted",
                    index === shown && "bg-muted",
                  )}
                >
                  <Mail aria-hidden="true" className="mt-0.5 shrink-0 text-muted-foreground" />
                  <span className="flex flex-col">
                    <Text size="small" weight="plus">
                      {one.subject}
                    </Text>
                    <Text size="small" className="text-muted-foreground">
                      {[waitText(one.waitHours, index, trigger), conditionText(one)]
                        .filter(Boolean)
                        .join(" · ")}
                    </Text>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </div>
        {message ? <BlocksPreview blocks={message.blocks} subject={message.subject} /> : null}
      </div>
    </SettingsPage>
  )
}
