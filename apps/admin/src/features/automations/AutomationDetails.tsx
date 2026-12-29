import { Button, Container, Input, Label } from "@openmers/ui"
import { useState } from "react"
import { RecordListField } from "../../components/RecordListField"
import { SettingsSection } from "../../components/SettingsPage"
import { m } from "../../paraglide/messages.js"
import type { useAutomationUpdate } from "./AutomationPage"
import type { Automation } from "./triggers"

/** The name of an automation, and the group whose new members start it. */
export function AutomationDetails({
  automation,
  update,
}: {
  automation: Automation
  update: ReturnType<typeof useAutomationUpdate>
}) {
  const { trigger } = automation
  const [name, setName] = useState(automation.name)
  const [group, setGroup] = useState(automation.group?.id ?? "")
  const dirty = name.trim() !== automation.name || group !== (automation.group?.id ?? "")
  return (
    <SettingsSection title={m.aut_details()}>
      <Container>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            update.mutate({
              name: name.trim(),
              ...(trigger === "group_joined" ? { group: group || null } : {}),
            })
          }}
        >
          <div className="flex max-w-lg flex-col gap-1">
            <Label htmlFor="automation-name">{m.name()}</Label>
            <Input
              id="automation-name"
              maxLength={120}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          {trigger === "group_joined" ? (
            <RecordListField
              id="automation-group"
              label={m.customer_group()}
              type="customer group"
              single
              disabled={update.isPending}
              value={group}
              onChange={setGroup}
            />
          ) : null}
          <div className="flex justify-end">
            <Button
              type="submit"
              disabled={!dirty || name.trim() === ""}
              isLoading={update.isPending}
            >
              {m.save()}
            </Button>
          </div>
        </form>
      </Container>
    </SettingsSection>
  )
}
