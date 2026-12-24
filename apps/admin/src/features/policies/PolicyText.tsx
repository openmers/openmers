import { Button, Input, Label, prompt } from "@openmers/ui"
import { RichTextEditor } from "../../components/RichTextEditor"
import { m } from "../../paraglide/messages.js"
import { renderContent } from "../pages/markdown"
import { PolicyDisclaimer } from "./PolicyDisclaimer"
import type { PolicyVariable, Template } from "./policyRoles"

export type Draft = { title: string; bodyMd: string }

/** A policy written by hand in one language, from scratch or from our text. */
export function PolicyText({
  draft: { title, bodyMd },
  template,
  variables,
  disabled,
  onChange,
}: {
  draft: Draft
  template: Template | undefined
  variables: readonly PolicyVariable[]
  disabled: boolean
  onChange: (patch: Partial<Draft>) => void
}) {
  async function insertTemplate() {
    if (!template) return
    const replace =
      !bodyMd.trim() ||
      (await prompt({
        title: m.replace_this_text(),
        description: m.the_template_takes_the_place_of_what_is(),
        confirmText: m.replace(),
      }))
    if (replace) onChange({ title: template.title, bodyMd: renderContent(template.bodyMd) })
  }

  return (
    <>
      {template && !disabled ? (
        <div className="flex items-start justify-between gap-4 rounded-lg border bg-muted p-3">
          <PolicyDisclaimer />
          <Button type="button" size="small" variant="secondary" onClick={insertTemplate}>
            {m.insert_template()}
          </Button>
        </div>
      ) : null}
      <div className="flex flex-col gap-1">
        <Label htmlFor="policy-title">{m.title()}</Label>
        <Input
          id="policy-title"
          maxLength={300}
          value={title}
          disabled={disabled}
          onChange={(event) => onChange({ title: event.target.value })}
        />
      </div>
      <RichTextEditor
        value={renderContent(bodyMd)}
        placeholder={m.write_the_policy_or_insert_the_template()}
        disabled={disabled}
        variables={variables}
        onChange={(html) => onChange({ bodyMd: html })}
      />
    </>
  )
}
