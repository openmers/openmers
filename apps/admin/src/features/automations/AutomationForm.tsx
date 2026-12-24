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
      toast.success("Automation saved")
      onClose()
    },
  })
  const test = useMutation({
    mutationFn: () => rpc.admin.automations.testSend({ kind }),
    onSuccess: (result) =>
      result.status === "sent"
        ? toast.success("Test sent to your own address")
        : toast.error(result.error ?? "The test could not be sent"),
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
            <Label htmlFor="automation-on">Send this e-mail</Label>
          </div>
          <Hint>
            It starts with customers whose turn comes after you turn it on. For everybody before
            that, send a campaign.
          </Hint>
        </div>
        <div className="flex max-w-xs flex-col gap-1">
          <Label htmlFor="automation-wait">
            Wait ({unit}) {after}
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
              Enter a whole number, up to a year.
            </Hint>
          )}
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="automation-subject">Subject</Label>
          <Input
            id="automation-subject"
            maxLength={200}
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1">
          <Label>Body</Label>
          <RichTextEditor value={body} placeholder="Write your e-mail" onChange={setBody} />
          <Hint>
            Your logo, address and an unsubscribe link are added. To give a discount, make a code
            under Promotions and write it here.
          </Hint>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" disabled={save.isPending} onClick={onClose}>
            Cancel
          </Button>
          <MailPreview subject={subject} body={body} />
          <Button
            type="button"
            variant="secondary"
            isLoading={test.isPending}
            disabled={textChanged}
            title={textChanged ? "Save your changes first" : undefined}
            onClick={() => test.mutate()}
          >
            Send me a test
          </Button>
          <Button type="submit" isLoading={save.isPending} disabled={!valid}>
            Save
          </Button>
        </div>
      </form>
    </Container>
  )
}
