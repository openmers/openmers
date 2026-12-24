import { type FormEvent, type MouseEvent, useRef, useState, useSyncExternalStore } from "react"
import { m } from "../../paraglide/messages.js"
import { Input } from "../../ui/input"
import {
  Prompt,
  PromptAction,
  PromptCancel,
  PromptContent,
  PromptDescription,
  PromptFooter,
  PromptHeader,
  PromptTitle,
} from "./Prompt"
import { getPromptRequest, settlePrompt, subscribePrompt } from "./prompt-state"

// The kit's `hooks/use-prompt`: a confirmation dialog that returns a promise. One `<PromptHost />` in the root layout.
export function PromptHost() {
  const current = useSyncExternalStore(subscribePrompt, getPromptRequest, getPromptRequest)
  const [input, setInput] = useState("")
  const [inputFor, setInputFor] = useState(current)
  const inputRef = useRef<HTMLInputElement>(null)

  // A new request starts with an empty verification field.
  if (inputFor !== current) {
    setInputFor(current)
    setInput("")
  }

  const validInput = !current?.verificationText || input === current.verificationText
  const instructionParts = current?.verificationInstruction?.includes("{val}")
    ? current.verificationInstruction.split("{val}")
    : [m.please_type(), m.to_confirm()]

  function confirm(event: FormEvent | MouseEvent) {
    // Stops the native submit and the Radix auto close, which would settle the prompt as cancelled.
    event.preventDefault()
    if (validInput) settlePrompt(true)
  }

  return (
    <Prompt
      open={current !== null}
      variant={current?.variant ?? "danger"}
      onOpenChange={(open) => {
        if (!open) settlePrompt(false)
      }}
    >
      <PromptContent
        onOpenAutoFocus={(event) => {
          if (!inputRef.current) return
          event.preventDefault()
          inputRef.current.focus()
        }}
      >
        <form onSubmit={confirm} className="grid gap-3">
          <PromptHeader>
            <PromptTitle>{current?.title}</PromptTitle>
            <PromptDescription>{current?.description}</PromptDescription>
          </PromptHeader>
          {current?.verificationText && (
            <div className="flex flex-col gap-2">
              <label className="text-sm text-muted-foreground" htmlFor="prompt-verification">
                {instructionParts[0]}{" "}
                <span className="font-medium text-foreground">{current.verificationText}</span>{" "}
                {instructionParts[1]}
              </label>
              <Input
                ref={inputRef}
                autoComplete="off"
                id="prompt-verification"
                placeholder={current.verificationText}
                value={input}
                onChange={(event) => setInput(event.currentTarget.value)}
              />
            </div>
          )}
          <PromptFooter>
            <PromptCancel>{current?.cancelText ?? m.cancel()}</PromptCancel>
            <PromptAction
              type={current?.verificationText ? "submit" : "button"}
              disabled={!validInput}
              onClick={confirm}
            >
              {current?.confirmText ?? m.confirm()}
            </PromptAction>
          </PromptFooter>
        </form>
      </PromptContent>
    </Prompt>
  )
}
