import {
  Alert,
  Button,
  Container,
  Heading,
  Hint,
  Input,
  Label,
  Switch,
  Text,
  toast,
} from "@openmers/ui"
import { useMutation } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { RichTextEditor } from "../../components/RichTextEditor"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { MailPreview } from "../campaigns/MailPreview"
import { AUTOMATION_KINDS, type Automation, UNIT_HOURS, waitUnit } from "./automationKinds"

const YEAR_HOURS = 8_760

/** Text, wait and switch of one automatic e-mail. */
export function AutomationForm({
  automation,
  onClose,
}: {
  automation: Automation
  onClose: () => void
}) {
  const { kind } = automation
  const { name, description, after } = AUTOMATION_KINDS[kind]
  const [unit] = useState(() => waitUnit(automation))
  const [enabled, setEnabled] = useState(automation.enabled)
  const [wait, setWait] = useState(String(automation.delayHours / UNIT_HOURS[unit]))
  const [subject, setSubject] = useState(automation.subject)
  const [body, setBody] = useState(automation.body)
  const delayHours = wait.trim() === "" ? Number.NaN : Number(wait) * UNIT_HOURS[unit]
  const waitOk = Number.isInteger(delayHours) && delayHours >= 0 && delayHours <= YEAR_HOURS
  const textChanged = subject !== automation.subject || body !== automation.body

  const save = useMutation({
    mutationFn: () =>
      rpc.admin.automations.update({
        kind,
        enabled,
        delayHours,
        subject: subject.trim(),
        body: body.trim(),
      }),
    onSuccess: () => {
      toast.success(m.automation_saved())
      onClose()
    },
  })
  const test = useMutation({
    mutationFn: () => rpc.admin.automations.testSend({ kind }),
    onSuccess: (result) =>
      result.status === "sent"
        ? toast.success(m.test_sent_to_your_own_address())
        : toast.error(result.error ?? m.the_test_could_not_be_sent()),
    onError: (error) => toast.error(toApiError(error).message),
  })
  const valid = waitOk && subject.trim() !== "" && body.trim() !== ""

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (valid) save.mutate()
  }

  return (
    <Container>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <Heading level="h2">{name}</Heading>
          <Text size="small" className="text-muted-foreground">
            {description}
          </Text>
        </div>
        {save.error ? <Alert variant="error">{toApiError(save.error).message}</Alert> : null}
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <Switch id="automation-on" checked={enabled} onCheckedChange={setEnabled} />
            <Label htmlFor="automation-on">{m.send_this_e_mail()}</Label>
          </div>
          <Hint>{m.it_starts_with_customers_whose_turn_comes_after()}</Hint>
        </div>
        <div className="flex max-w-xs flex-col gap-1">
          <Label htmlFor="automation-wait">
            {m.wait({ unit: unit === "days" ? m.unit_days() : m.unit_hours(), after })}
          </Label>
          <Input
            id="automation-wait"
            type="number"
            min={0}
            value={wait}
            aria-invalid={waitOk ? undefined : true}
            onChange={(event) => setWait(event.target.value)}
          />
          {waitOk ? null : (
            <Hint variant="error" role="alert">
              {m.enter_a_whole_number_up_to_a_year()}
            </Hint>
          )}
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="automation-subject">{m.subject()}</Label>
          <Input
            id="automation-subject"
            maxLength={200}
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1">
          <Label>{m.body()}</Label>
          <RichTextEditor value={body} placeholder={m.write_your_e_mail()} onChange={setBody} />
          <Hint>{m.your_logo_address_and_an_unsubscribe_link_are()}</Hint>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" disabled={save.isPending} onClick={onClose}>
            {m.cancel()}
          </Button>
          <MailPreview subject={subject} body={body} />
          <Button
            type="button"
            variant="secondary"
            isLoading={test.isPending}
            disabled={textChanged}
            title={textChanged ? m.save_your_changes_first() : undefined}
            onClick={() => test.mutate()}
          >
            {m.send_me_a_test()}
          </Button>
          <Button type="submit" isLoading={save.isPending} disabled={!valid}>
            {m.save()}
          </Button>
        </div>
      </form>
    </Container>
  )
}
