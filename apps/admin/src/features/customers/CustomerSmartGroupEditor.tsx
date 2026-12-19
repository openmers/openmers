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
import { SmartGroupPreview, type SmartGroupPreviewResult } from "./CustomerSmartGroupPreview"
import { SmartGroupRuleBuilder } from "./SmartGroupRuleBuilder"
import type { SmartGroupDraft } from "./smartGroupRule"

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
          <FocusModalTitle>{draft?.id ? "Edit smart group" : "New smart group"}</FocusModalTitle>
        </FocusModalHeader>
        <FocusModalBody>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <Label htmlFor="smart-group-name">Name</Label>
              <Input
                id="smart-group-name"
                maxLength={100}
                value={draft?.name ?? ""}
                onChange={(event) => draft && onChange({ ...draft, name: event.target.value })}
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="smart-group-description">Description</Label>
              <Textarea
                id="smart-group-description"
                rows={3}
                maxLength={500}
                placeholder="Shown to admins only"
                value={draft?.description ?? ""}
                onChange={(event) =>
                  draft && onChange({ ...draft, description: event.target.value })
                }
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label>Rule</Label>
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
            Preview
          </Button>
          <FocusModalClose asChild>
            <Button type="button" variant="secondary" disabled={saving}>
              Cancel
            </Button>
          </FocusModalClose>
          <Button type="button" isLoading={saving} onClick={onSubmit}>
            Save
          </Button>
        </FocusModalFooter>
      </FocusModalContent>
    </FocusModal>
  )
}
