import { shop } from "@openmers/app"
import {
  Alert,
  Button,
  Container,
  Heading,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  Text,
  toast,
} from "@openmers/ui"
import { Send } from "@openmers/ui/icons"
import { type FormEvent, useState } from "react"
import { colorsOf, type Look } from "../lib/look"
import { wordsOf } from "../storefront/words"
import type { adminWordsOf } from "./words"

const VARIANTS = { filled: "primary", outline: "secondary", plain: "transparent" } as const

/** How the button on the cart page looks, with a preview: there it has the corners and font of the theme. */
export function Settings({
  saved,
  suggested,
  words,
  lang,
}: {
  saved: Look
  /** Where the choice of a color starts. */
  suggested: string
  words: ReturnType<typeof adminWordsOf>
  lang: string
}) {
  const [look, setLook] = useState(saved)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string>()
  const change = (part: Partial<Look>) => setLook((before) => ({ ...before, ...part }))

  async function save(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setProblem(undefined)
    try {
      setLook(await shop.run<Look>("save", look))
      toast.success(words.saved)
    } catch (error) {
      setProblem((error as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Container>
      <form onSubmit={save} className="flex flex-col gap-4">
        <Heading level="h2">{words.button}</Heading>
        <div className="flex flex-col gap-1">
          <Label htmlFor="text">{words.text}</Label>
          <Input
            id="text"
            maxLength={40}
            value={look.text}
            onChange={(event) => change({ text: event.target.value })}
          />
          <Text size="small" className="text-muted-foreground">
            {words.textHint}
          </Text>
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="style">{words.style}</Label>
          <Select
            value={look.style}
            onValueChange={(style) => change({ style: style as Look["style"] })}
          >
            <SelectTrigger id="style">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(["filled", "outline", "plain"] as const).map((style) => (
                <SelectItem key={style} value={style}>
                  {words[style]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-3">
          <Switch
            id="own"
            checked={look.color !== null}
            onCheckedChange={(own) => change({ color: own ? suggested : null })}
          />
          <div className="flex flex-col">
            <Label htmlFor="own">{words.own}</Label>
            <Text size="small" className="text-muted-foreground">
              {words.ownHint}
            </Text>
          </div>
        </div>
        {look.color === null ? null : (
          <div className="flex w-24 flex-col gap-1">
            <Label htmlFor="color">{words.color}</Label>
            <Input
              id="color"
              type="color"
              value={look.color}
              onChange={(event) => change({ color: event.target.value })}
            />
          </div>
        )}
        <div className="flex max-w-xs flex-col gap-1">
          <Text size="small" weight="plus">
            {words.preview}
          </Text>
          <Button type="button" variant={VARIANTS[look.style]} style={colorsOf(look)}>
            <Send />
            {look.text || wordsOf(lang).share}
          </Button>
        </div>
        {problem ? <Alert variant="error">{problem}</Alert> : null}
        <div>
          <Button type="submit" isLoading={busy}>
            {words.save}
          </Button>
        </div>
      </form>
    </Container>
  )
}
