import {
  Button,
  FocusModal,
  FocusModalBody,
  FocusModalClose,
  FocusModalContent,
  FocusModalFooter,
  FocusModalHeader,
  FocusModalTitle,
  Input,
  Label,
  Textarea,
} from "@openmers/ui"
import { Eye } from "@openmers/ui/icons"
import { m } from "../../paraglide/messages.js"
import { SmartGroupPreview, type SmartGroupPreviewResult } from "./CustomerSmartGroupPreview"
import { SmartGroupRuleBuilder } from "./SmartGroupRuleBuilder"
import { parseRule, type SmartGroupDraft } from "./smartGroupRule"
import { SMART_GROUP_STARTS } from "./smartGroupStarts"

export type { SmartGroupDraft }

/** Rule editor for a new or existing smart group, with a preview of the customers it matches. */
export function CustomerSmartGroupEditor({
  draft,
  onChange,
  onClose,
  onSubmit,
  onPreview,
  preview,
  previewLoading,
  saving,
}: {
  draft: SmartGroupDraft | null
  onChange: (draft: SmartGroupDraft) => void
  onClose: () => void
  onSubmit: () => void
  onPreview: () => void
  preview: SmartGroupPreviewResult | null
  previewLoading: boolean
  saving: boolean
}) {
  return (
    <FocusModal open={draft !== null} onOpenChange={(open) => !open && onClose()}>
      <FocusModalContent>
        <FocusModalHeader>
          <FocusModalTitle>
            {draft?.id ? m.edit_smart_group() : m.new_smart_group()}
          </FocusModalTitle>
        </FocusModalHeader>
        <FocusModalBody>
          <div className="flex flex-col gap-4">
            {draft && !draft.id ? (
              <div className="flex flex-col gap-2">
                <Label>{m.start_from()}</Label>
                <div className="flex flex-wrap gap-2">
                  {SMART_GROUP_STARTS.map(({ name, rule }) => (
                    <Button
                      key={name}
                      type="button"
                      size="small"
                      variant="secondary"
                      onClick={() => onChange({ ...draft, name, rule: parseRule(rule) })}
                    >
                      {name}
                    </Button>
                  ))}
                </div>
              </div>
            ) : null}
            <div className="flex flex-col gap-1">
              <Label htmlFor="smart-group-name">{m.name()}</Label>
              <Input
                id="smart-group-name"
                maxLength={100}
                value={draft?.name ?? ""}
                onChange={(event) => draft && onChange({ ...draft, name: event.target.value })}
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="smart-group-description">{m.description()}</Label>
              <Textarea
                id="smart-group-description"
                rows={3}
                maxLength={500}
                placeholder={m.shown_to_admins_only()}
                value={draft?.description ?? ""}
                onChange={(event) =>
                  draft && onChange({ ...draft, description: event.target.value })
                }
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label>{m.rule()}</Label>
              <SmartGroupRuleBuilder
                rule={draft?.rule ?? { kind: "group", mode: "all", conditions: [] }}
                onChange={(rule) => draft && onChange({ ...draft, rule })}
              />
            </div>
            <SmartGroupPreview preview={preview} loading={previewLoading} />
          </div>
        </FocusModalBody>
        <FocusModalFooter>
          <Button type="button" variant="secondary" isLoading={previewLoading} onClick={onPreview}>
            <Eye aria-hidden />
            {m.preview()}
          </Button>
          <FocusModalClose asChild>
            <Button type="button" variant="secondary" disabled={saving}>
              {m.cancel()}
            </Button>
          </FocusModalClose>
          <Button type="button" isLoading={saving} onClick={onSubmit}>
            {m.save()}
          </Button>
        </FocusModalFooter>
      </FocusModalContent>
    </FocusModal>
  )
}
