import { shop } from "@openmers/app"
import {
  Alert,
  Button,
  Label,
  RadioGroup,
  RadioGroupItem,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Text,
  toast,
} from "@openmers/ui"
import { useState } from "react"
import type { Account } from "../functions/state"
import type { Settings } from "../lib/types"
import { useWords } from "./words"

/** Sender name and İYS list; saving starts the sending. */
export function Sender(props: {
  account: Account
  settings: Settings | null
  onSaved: () => Promise<void>
}) {
  const { account, settings, onSaved } = props
  const words = useWords()
  const [sender, setSender] = useState(settings?.sender ?? account.senders[0] ?? "")
  const [audience, setAudience] = useState(settings?.audience ?? "consumer")
  const [problem, setProblem] = useState<string>()
  const [saving, setSaving] = useState(false)

  async function save() {
    setProblem(undefined)
    setSaving(true)
    try {
      await shop.run("save", { provider: account.id, sender, audience } satisfies Settings)
      await onSaved()
      toast.success(words.saved)
    } catch (error) {
      setProblem((error as Error).message)
    } finally {
      setSaving(false)
    }
  }

  if (account.senders.length === 0) return <Alert variant="warning">{words.noSenders}</Alert>
  return (
    <div className="grid gap-6 sm:grid-cols-2">
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <Label htmlFor="sender">{words.senderLabel}</Label>
          <Select value={sender} onValueChange={setSender}>
            <SelectTrigger id="sender">
              <SelectValue placeholder={words.pick} />
            </SelectTrigger>
            <SelectContent>
              {account.senders.map((name) => (
                <SelectItem key={name} value={name}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Text size="small" className="text-muted-foreground">
            {words.senderHint}
          </Text>
        </div>
        <div className="flex flex-col gap-2">
          <Label id="audience">{words.audience}</Label>
          <RadioGroup
            aria-labelledby="audience"
            value={audience}
            onValueChange={(value) => setAudience(value as Settings["audience"])}
          >
            {(["consumer", "business"] as const).map((value) => (
              <div key={value} className="flex items-center gap-2">
                <RadioGroupItem value={value} id={value} />
                <Label htmlFor={value}>{words[value]}</Label>
              </div>
            ))}
          </RadioGroup>
          <Text size="small" className="text-muted-foreground">
            {words.audienceHint}
          </Text>
        </div>
        {problem ? <Alert variant="error">{problem}</Alert> : null}
        <div>
          <Button onClick={save} isLoading={saving} disabled={!sender}>
            {settings ? words.save : words.start}
          </Button>
        </div>
      </div>
      <Picture sender={sender} />
    </div>
  )
}

/** Where the name stands on the phone of a customer. */
function Picture({ sender }: { sender: string }) {
  const words = useWords()
  return (
    <figure className="flex flex-col gap-2">
      <figcaption>
        <Text size="small" weight="plus">
          {words.pictureLabel}
        </Text>
      </figcaption>
      <div className="flex flex-1 flex-col gap-3 rounded-xl border bg-muted p-4 text-sm">
        <strong className="self-center rounded-full bg-card px-3 py-1 font-medium ring-2 ring-info-border">
          {sender || "…"}
        </strong>
        <span className="rounded-xl rounded-es-none bg-card p-3 shadow-xs">
          {words.pictureText}
        </span>
      </div>
    </figure>
  )
}
