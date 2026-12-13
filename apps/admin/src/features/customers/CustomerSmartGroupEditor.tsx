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

export type SmartGroupDraft = { id?: string; name: string; ruleText: string }

export const DEFAULT_RULE = JSON.stringify(
  { all: [{ field: "orders_count", op: ">=", value: 1 }] },
  null,
  2,
)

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
                value={draft?.name ?? ""}
                onChange={(event) => draft && onChange({ ...draft, name: event.target.value })}
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="smart-group-rule">Rule (JSON)</Label>
              <Textarea
                id="smart-group-rule"
                className="min-h-48 font-mono"
                value={draft?.ruleText ?? ""}
                onChange={(event) => draft && onChange({ ...draft, ruleText: event.target.value })}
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
