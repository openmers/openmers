import { unfinishedBlock } from "@openmers/contract/messageBlocks"
import { StatusBadge, Switch } from "@openmers/ui"
import { Mail, MessageCircle } from "@openmers/ui/icons"
import { LinkRow, LinkRows } from "../../components/LinkRows"
import { m } from "../../paraglide/messages.js"
import { messageTitle } from "../messages/ChannelField"
import type { useAutomationUpdate } from "./AutomationPage"
import { rateText, salesText } from "./FiguresBar"
import { type Automation, conditionText, waitText } from "./triggers"

/** The messages in the order they go out; each opens on a page of its own. */
export function MessageRows({
  automation,
  canWrite,
  update,
}: {
  automation: Automation
  canWrite: boolean
  update: ReturnType<typeof useAutomationUpdate>
}) {
  const { id: automationId, trigger, messages } = automation
  return (
    <LinkRows label={m.aut_messages_title()}>
      {messages.map((message, index) => {
        const { id, channel, active, blocks, figures, waitHours } = message
        const unfinished =
          (channel === "email" && message.subject === "") || unfinishedBlock(blocks) !== undefined
        const title = messageTitle(message)
        return (
          <LinkRow
            key={id}
            icon={channel === "whatsapp" ? MessageCircle : Mail}
            link={{
              to: "/automations/$automationId/$messageId",
              params: { automationId, messageId: id },
            }}
            title={title}
            hint={
              <>
                {[waitText(waitHours, index, trigger), conditionText(message)]
                  .filter(Boolean)
                  .join(" · ")}
                {figures.sent > 0 ? (
                  <span className="block tabular-nums">
                    {m.aut_message_figures({
                      sent: figures.sent,
                      clicks: rateText(figures.clicks, figures.sent),
                      sales: salesText(figures),
                    })}
                  </span>
                ) : null}
              </>
            }
            end={
              <>
                {unfinished ? <StatusBadge color="orange">{m.aut_unfinished()}</StatusBadge> : null}
                <Switch
                  aria-label={title}
                  checked={active}
                  disabled={!canWrite || update.isPending}
                  onCheckedChange={(next) =>
                    update.mutate({
                      messages: messages.map((one) =>
                        one.id === id ? { ...one, active: next } : one,
                      ),
                    })
                  }
                />
              </>
            }
          />
        )
      })}
    </LinkRows>
  )
}
