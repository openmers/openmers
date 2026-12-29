import type { MessageBlock } from "@openmers/contract/messageBlocks"
import {
  Button,
  cn,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  IconButton,
  Text,
} from "@openmers/ui"
import { ArrowDown, ArrowUp, Plus } from "@openmers/ui/icons"
import { useState } from "react"
import { rowCardClass } from "../../components/LinkRows"
import { RemoveButton } from "../../components/RemoveButton"
import { m } from "../../paraglide/messages.js"
import { BlockFields } from "./BlockFields"
import { BLOCK_KINDS, BLOCK_ORDER } from "./blockKinds"

/** A part while it is edited; the key keeps its editor in place when parts are moved. */
export type EditedBlock = { key: number; block: MessageBlock }

let last = 0
export const edited = (block: MessageBlock): EditedBlock => ({ key: ++last, block })

/** The parts of a message in their order: add, change, move and remove. */
export function BlockList({
  value,
  without,
  onChange,
}: {
  value: readonly EditedBlock[]
  /** A part that cannot be added here. */
  without?: MessageBlock["type"]
  onChange: (value: EditedBlock[]) => void
}) {
  const [open, setOpen] = useState<number | null>(null)
  function move(from: number, by: number) {
    const next = [...value]
    const [taken] = next.splice(from, 1)
    if (taken) next.splice(from + by, 0, taken)
    onChange(next)
  }
  return (
    <div className="flex flex-col gap-2">
      {value.map(({ key, block }, index) => {
        const { label, icon: Icon } = BLOCK_KINDS[block.type]
        const shown = open === key
        return (
          <section key={key} aria-label={label} className={cn(rowCardClass, "flex flex-col")}>
            <div className="flex items-center gap-1 px-3 py-2">
              <button
                type="button"
                aria-expanded={shown}
                className="flex min-w-0 flex-1 items-center gap-2 text-start"
                onClick={() => setOpen(shown ? null : key)}
              >
                <Icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                <Text size="small" weight="plus" className="shrink-0">
                  {label}
                </Text>
                <Text size="small" className="truncate text-muted-foreground">
                  {summary(block)}
                </Text>
              </button>
              <IconButton
                type="button"
                size="small"
                variant="transparent"
                aria-label={m.move_up({ name: label })}
                disabled={index === 0}
                onClick={() => move(index, -1)}
              >
                <ArrowUp />
              </IconButton>
              <IconButton
                type="button"
                size="small"
                variant="transparent"
                aria-label={m.move_down({ name: label })}
                disabled={index === value.length - 1}
                onClick={() => move(index, 1)}
              >
                <ArrowDown />
              </IconButton>
              <RemoveButton
                name={label}
                onClick={() => onChange(value.filter((one) => one.key !== key))}
              />
            </div>
            {shown && block.type !== "divider" ? (
              <div className="flex flex-col gap-3 border-t border-border p-3">
                <BlockFields
                  block={block}
                  onChange={(next) =>
                    onChange(value.map((one) => (one.key === key ? { key, block: next } : one)))
                  }
                />
              </div>
            ) : null}
          </section>
        )
      })}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="secondary" className="self-start">
            <Plus aria-hidden="true" />
            {m.block_add()}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          {BLOCK_ORDER.filter((kind) => kind !== without).map((kind) => {
            const { label, icon: Icon, start } = BLOCK_KINDS[kind]
            return (
              <DropdownMenuItem
                key={kind}
                onSelect={() => {
                  const added = edited(start())
                  onChange([...value, added])
                  setOpen(added.key)
                }}
              >
                <Icon aria-hidden="true" />
                {label}
              </DropdownMenuItem>
            )
          })}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

/** A few words that tell one closed part from another. */
function summary(block: MessageBlock): string {
  if (block.type === "text")
    return block.html
      .replace(/<[^>]*>/g, " ")
      .replace(/&nbsp;/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 80)
  if (block.type === "button") return block.label
  if (block.type === "discount") return block.code || m.block_choose_discount()
  if (block.type === "image") return block.alt
  return ""
}
