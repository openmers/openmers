import { Alert, Button, Container, Hint, Label, Switch, Text } from "@openmers/ui"
import { Plus } from "@openmers/ui/icons"
import { useState } from "react"
import { FormSheet } from "../../components/FormSheet"
import { RemoveButton } from "../../components/RemoveButton"
import { m } from "../../paraglide/messages.js"
import { PersonalizationFieldForm, personalizationLook } from "./PersonalizationFieldForm"
import {
  emptyPersonalizationField,
  MAX_FIELDS,
  type PersonalizationFieldValues,
  type PersonalizationValues,
} from "./personalizationForm"
import { rowProblem } from "./personalizationProblem"

/** What the buyer is asked: a switch, and a line for each field that opens its form from below. */
export function PersonalizationFields({
  value,
  currencies = [],
  disabled,
  error,
  onChange,
}: {
  value: PersonalizationValues
  /** Currencies an extra price is asked in. */
  currencies?: readonly string[]
  disabled: boolean
  error?: string
  onChange: (value: PersonalizationValues) => void
}) {
  // kept apart until it is done, so a cancelled one leaves no trace
  const [draft, setDraft] = useState<PersonalizationFieldValues | null>(null)
  const [opened, setOpened] = useState(draft)
  // the form keeps what it shows while it goes down again
  const [isOpen, setIsOpen] = useState(false)
  const [isNew, setIsNew] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const { fields } = value
  const at = draft ? fields.findIndex((field) => field.id === draft.id) : -1

  function open(field: PersonalizationFieldValues) {
    setProblem(null)
    setDraft(field)
    setOpened(field)
    setIsNew(!fields.includes(field))
    setIsOpen(true)
  }
  function keep() {
    if (!draft) return
    const wrong = rowProblem(draft, (at === -1 ? fields.length : at) + 1)
    setProblem(wrong)
    if (wrong) return
    onChange({ ...value, fields: at === -1 ? [...fields, draft] : fields.with(at, draft) })
    setIsOpen(false)
  }

  return (
    <fieldset className="flex flex-col gap-3" disabled={disabled}>
      <legend className="font-medium text-foreground text-sm">{m.personalization()}</legend>
      <Text size="small" className="text-muted-foreground">
        {m.ask_the_customer_for_extra_input_when_ordering()}
      </Text>
      <div className="flex items-center gap-2">
        <Switch
          id="personalization-enabled"
          checked={value.enabled}
          onCheckedChange={(enabled) => onChange({ ...value, enabled })}
        />
        <Label htmlFor="personalization-enabled">{m.enable_personalization()}</Label>
      </div>
      {error ? (
        <Hint variant="error" data-error="">
          {error}
        </Hint>
      ) : null}
      {value.enabled ? (
        <>
          {fields.length > 0 ? (
            <ul className="flex flex-col divide-y divide-divider">
              {fields.map((field) => {
                const [type, Icon] = personalizationLook(field)
                const name = field.label || field.key
                return (
                  <li key={field.id} className="flex items-center gap-2 py-1">
                    <button
                      type="button"
                      aria-label={m.edit_2({ name })}
                      className="squircle flex min-h-10 min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-(--radius-item) px-2 text-start text-sm outline-ring hover:bg-muted focus-visible:outline-2"
                      onClick={() => open(field)}
                    >
                      <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                      <span className="min-w-0 flex-1 break-words">{name}</span>
                      <span className="text-muted-foreground">
                        {[type, field.required ? m.required() : null].filter(Boolean).join(" · ")}
                      </span>
                    </button>
                    <RemoveButton
                      name={name}
                      onClick={() =>
                        onChange({ ...value, fields: fields.filter((row) => row !== field) })
                      }
                    />
                  </li>
                )
              })}
            </ul>
          ) : null}
          <Button
            type="button"
            variant="secondary"
            size="small"
            className="self-start"
            disabled={fields.length >= MAX_FIELDS}
            onClick={() => open(emptyPersonalizationField())}
          >
            <Plus aria-hidden />
            {m.add_field()}
          </Button>
        </>
      ) : null}
      <FormSheet
        open={isOpen}
        title={isNew ? m.add_field() : m.edit_2({ name: draft?.label || draft?.key || "" })}
        saveLabel={isNew ? m.add_2() : m.done()}
        dirty={JSON.stringify(draft) !== JSON.stringify(opened)}
        onSave={keep}
        onClose={() => setIsOpen(false)}
      >
        {problem ? <Alert variant="error">{problem}</Alert> : null}
        {draft ? (
          <Container className="flex flex-col gap-4">
            <PersonalizationFieldForm field={draft} currencies={currencies} onChange={setDraft} />
          </Container>
        ) : null}
      </FormSheet>
    </fieldset>
  )
}
