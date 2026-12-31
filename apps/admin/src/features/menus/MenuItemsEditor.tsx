import {
  Button,
  Hint,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  StatusBadge,
} from "@openmers/ui"
import { Plus, Trash2 } from "@openmers/ui/icons"
import { m } from "../../paraglide/messages.js"
import { MenuRecordPicker } from "./MenuRecordPicker"
import {
  type DraftItem,
  insertChild,
  insertSibling,
  type MenuErrors,
  moveItem,
  newDraftItem,
  removeItem,
  updateItem,
} from "./menuTree"
import {
  MENU_MAX_DEPTH,
  MENU_MAX_LABEL_LENGTH,
  MENU_MAX_URL_LENGTH,
  MENU_TARGET_LABELS,
  MENU_TARGET_TYPES,
  type MenuTargetType,
} from "./menuTypes"

type Props = {
  items: DraftItem[]
  errors: MenuErrors
  canSave: boolean
  depth?: number
  onChange: (items: DraftItem[]) => void
}

/** Whether an item error belongs to the given field (validation emits one message per item). */
function fieldInvalid(message: string | undefined, field: "label" | "target"): true | undefined {
  if (message === undefined) return undefined
  const isLabel = [m.label_is_required(), m.label_is_too_long()].some((text) => text === message)
  return (field === "label" ? isLabel : !isLabel) ? true : undefined
}

/** Nested, ordered menu items with add/remove/move controls (no drag and drop). */
export function MenuItemsEditor({ items, errors, canSave, depth = 1, onChange }: Props) {
  if (items.length === 0) {
    return <Hint>{m.no_items_yet()}</Hint>
  }

  return (
    <ul className="flex flex-col gap-3">
      {items.map((item, index) => (
        <li key={item.id} className="rounded-lg border border-border p-3">
          <div className="flex flex-col gap-2">
            <div className="grid gap-2 md:grid-cols-3">
              <div className="flex flex-col gap-1">
                <Label htmlFor={`label-${item.id}`}>{m.label()}</Label>
                <Input
                  id={`label-${item.id}`}
                  maxLength={MENU_MAX_LABEL_LENGTH}
                  value={item.label}
                  disabled={!canSave}
                  aria-invalid={fieldInvalid(errors.items[item.id], "label")}
                  onChange={(event) =>
                    onChange(updateItem(items, item.id, { label: event.target.value }))
                  }
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor={`type-${item.id}`}>{m.target_type()}</Label>
                <Select
                  value={item.targetType}
                  disabled={!canSave}
                  onValueChange={(value) =>
                    onChange(
                      updateItem(items, item.id, {
                        targetType: value as MenuTargetType,
                        target: "",
                      }),
                    )
                  }
                >
                  <SelectTrigger id={`type-${item.id}`}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MENU_TARGET_TYPES.map((type) => (
                      <SelectItem key={type} value={type}>
                        {MENU_TARGET_LABELS[type]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor={`target-${item.id}`}>{m.target()}</Label>
                {item.targetType === "url" ? (
                  <Input
                    id={`target-${item.id}`}
                    maxLength={MENU_MAX_URL_LENGTH}
                    value={item.target}
                    disabled={!canSave}
                    placeholder={m.https_example_com_or_path()}
                    aria-invalid={fieldInvalid(errors.items[item.id], "target")}
                    onChange={(event) =>
                      onChange(updateItem(items, item.id, { target: event.target.value }))
                    }
                  />
                ) : (
                  <MenuRecordPicker
                    id={`target-${item.id}`}
                    type={item.targetType}
                    target={item.target}
                    disabled={!canSave}
                    invalid={fieldInvalid(errors.items[item.id], "target")}
                    onPick={(record) =>
                      onChange(
                        updateItem(items, item.id, {
                          target: record.id,
                          broken: false,
                          ...(item.label.trim() === "" ? { label: record.name } : {}),
                        }),
                      )
                    }
                  />
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {item.broken ? <StatusBadge color="red">{m.broken_target()}</StatusBadge> : null}
              {errors.items[item.id] ? <Hint variant="error">{errors.items[item.id]}</Hint> : null}
            </div>

            {canSave ? (
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="small"
                  variant="secondary"
                  disabled={depth >= MENU_MAX_DEPTH}
                  onClick={() => onChange(insertChild(items, item.id, newDraftItem()))}
                >
                  <Plus aria-hidden />
                  {m.add_child()}
                </Button>
                <Button
                  type="button"
                  size="small"
                  variant="secondary"
                  onClick={() => onChange(insertSibling(items, item.id, newDraftItem()))}
                >
                  <Plus aria-hidden />
                  {m.add_sibling()}
                </Button>
                <Button
                  type="button"
                  size="small"
                  variant="secondary"
                  disabled={index === 0}
                  onClick={() => onChange(moveItem(items, item.id, -1))}
                >
                  {m.move_up_2()}
                </Button>
                <Button
                  type="button"
                  size="small"
                  variant="secondary"
                  disabled={index === items.length - 1}
                  onClick={() => onChange(moveItem(items, item.id, 1))}
                >
                  {m.move_down_2()}
                </Button>
                <Button
                  type="button"
                  size="small"
                  variant="danger"
                  onClick={() => onChange(removeItem(items, item.id))}
                >
                  <Trash2 aria-hidden />
                  {m.remove_2()}
                </Button>
              </div>
            ) : null}
          </div>

          {item.children.length > 0 ? (
            <div className="mt-3 border-s border-border ps-3">
              <MenuItemsEditor
                items={item.children}
                errors={errors}
                canSave={canSave}
                depth={depth + 1}
                onChange={(children) => onChange(updateItem(items, item.id, { children }))}
              />
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  )
}
