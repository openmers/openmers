import { Button, Checkbox, Container, Hint, Input, Label, Switch } from "@openmers/ui"
import { type ReactNode, useState } from "react"
import { languageName, useShopLanguages } from "../../lib/languages"
import { m } from "../../paraglide/messages.js"
import { FieldRulesForm, hasRules } from "./FieldRulesForm"
import { FieldTypeField } from "./FieldTypeField"
import { FieldUses } from "./FieldUses"
import { type FieldForm, forTeamOnly } from "./fieldForm"
import { kindParts } from "./fieldKinds"
import { canTranslate, type FieldEntity, TEAM_ONLY } from "./fieldTypes"

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-3">
      <h3 className="font-medium text-base">{title}</h3>
      <Container className="flex flex-col gap-4">{children}</Container>
    </section>
  )
}

/** The inputs of one definition; key, type and shape are fixed once it is created. */
export function FieldDefinitionForm({
  entity,
  form,
  created,
  onChange,
}: {
  entity: FieldEntity
  form: FieldForm
  created: boolean
  onChange: (form: FieldForm) => void
}) {
  const languages = useShopLanguages()
  const [describing, setDescribing] = useState(form.description !== "")
  const change = (patch: Partial<FieldForm>) => onChange({ ...form, ...patch })
  const teamOnly = forTeamOnly(entity, form.kind)

  return (
    <>
      <Container className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <Label htmlFor="field-name">{m.name()}</Label>
          <Input
            id="field-name"
            value={form.name}
            maxLength={100}
            placeholder={m.material()}
            onChange={(event) => change({ name: event.target.value })}
          />
        </div>
        <FieldTypeField form={form} created={created} onChange={change} />
        {describing ? (
          <div className="flex flex-col gap-1">
            <Label htmlFor="field-description">{m.help_text_for_your_team()}</Label>
            <Input
              id="field-description"
              value={form.description}
              maxLength={500}
              onChange={(event) => change({ description: event.target.value })}
            />
          </div>
        ) : (
          <Button
            type="button"
            size="small"
            variant="transparent"
            className="-ms-2 self-start"
            onClick={() => setDescribing(true)}
          >
            {m.add_description()}
          </Button>
        )}
      </Container>
      {hasRules(form) ? (
        <Part title={m.validation()}>
          <FieldRulesForm form={form} onChange={change} />
        </Part>
      ) : null}
      <Part title={m.settings()}>
        {teamOnly ? (
          TEAM_ONLY.has(entity) ? null : (
            <Hint>{m.team_reference_hint()}</Hint>
          )
        ) : (
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor="field-public">{m.show_in_the_shop()}</Label>
            <Switch
              id="field-public"
              checked={form.public}
              onCheckedChange={(shown) => change({ public: shown })}
            />
          </div>
        )}
        {canTranslate(kindParts(form.kind).type) && form.kind !== "choices" ? (
          <div className="flex items-center gap-2">
            <Checkbox
              id="field-translated"
              checked={form.translated}
              disabled={created}
              onCheckedChange={(translated) => change({ translated })}
            />
            <Label htmlFor="field-translated">{m.written_separately_for_each_language()}</Label>
          </div>
        ) : null}
        {form.public && !teamOnly
          ? languages.map((lang) => (
              <div key={lang} className="flex flex-col gap-1">
                <Label htmlFor={`field-label-${lang}`}>
                  {m.name_in_the_shop({ lang: languageName(lang) })}
                </Label>
                <Input
                  id={`field-label-${lang}`}
                  value={form.labels[lang] ?? ""}
                  maxLength={100}
                  placeholder={form.name}
                  onChange={(event) =>
                    change({ labels: { ...form.labels, [lang]: event.target.value } })
                  }
                />
              </div>
            ))
          : null}
        <FieldUses entity={entity} form={form} onChange={change} />
        <div className="flex flex-col gap-1">
          <Label htmlFor="field-key">{m.key()}</Label>
          <Input
            id="field-key"
            value={form.key}
            maxLength={40}
            disabled={created}
            aria-describedby="field-key-hint"
            onChange={(event) => change({ key: event.target.value })}
          />
          <Hint id="field-key-hint">
            {created ? m.cannot_change() : m.made_from_the_name_when_empty_cannot_change()}
          </Hint>
        </div>
      </Part>
    </>
  )
}
