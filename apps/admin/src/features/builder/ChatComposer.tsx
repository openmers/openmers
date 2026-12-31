import {
  IconButton,
  PromptComposer,
  PromptComposerInput,
  PromptComposerSubmit,
  PromptComposerToolbar,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@openmers/ui"
import { Plus } from "@openmers/ui/icons"
import type { ReactNode } from "react"
import { m } from "../../paraglide/messages.js"
import { CsvAttachmentBar, CsvFileInput, type useCsvAttachment } from "./ChatAttachment"

/** Where the admin writes to the agent: text, a CSV file, the model and send. */
export function ChatComposer({
  draft,
  onDraft,
  onSubmit,
  csv,
  models,
  model,
  onModel,
  pending,
  disabled,
  topic,
  actions,
  placeholder = m.ask_the_agent(),
}: {
  draft: string
  onDraft: (draft: string) => void
  onSubmit: (text: string) => void
  csv: ReturnType<typeof useCsvAttachment>
  models: string[]
  model: string
  onModel: (model: string) => void
  /** The agent is answering. */
  pending: boolean
  disabled: boolean
  /** A picked wish above the text; with one the message may go without a text. */
  topic?: ReactNode
  /** More buttons before the send button. */
  actions?: ReactNode
  placeholder?: string
}) {
  return (
    <div className="flex flex-col gap-2">
      <CsvAttachmentBar attachment={csv.attachment} error={csv.error} onRemove={csv.clear} />
      <PromptComposer
        value={draft}
        onValueChange={onDraft}
        onSubmit={onSubmit}
        pending={pending}
        disabled={disabled}
        ready={topic !== undefined}
      >
        {topic ? <div className="flex px-3 pt-3">{topic}</div> : null}
        <PromptComposerInput aria-label={m.message()} maxLength={8000} placeholder={placeholder} />
        <PromptComposerToolbar>
          <CsvFileInput inputRef={csv.inputRef} onPick={(file) => void csv.pick(file)} />
          <IconButton
            type="button"
            variant="transparent"
            aria-label={m.attach()}
            title={m.attach_csv_file()}
            disabled={disabled}
            onClick={() => csv.inputRef.current?.click()}
          >
            <Plus aria-hidden />
          </IconButton>
          {models.length > 1 && (
            <Select size="small" value={model} disabled={disabled} onValueChange={onModel}>
              <SelectTrigger aria-label={m.model()}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {models.map((id) => (
                  <SelectItem key={id} value={id}>
                    {id}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <div className="ms-auto flex items-center gap-1">
            {actions}
            <PromptComposerSubmit aria-label={pending ? m.working() : m.send()} />
          </div>
        </PromptComposerToolbar>
      </PromptComposer>
    </div>
  )
}
