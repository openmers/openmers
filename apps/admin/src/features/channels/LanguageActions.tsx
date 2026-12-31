import {
  Button,
  buttonVariants,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  prompt,
} from "@openmers/ui"
import { Languages, Star, Trash2 } from "@openmers/ui/icons"
import { Link } from "@tanstack/react-router"
import { languageName } from "../../lib/languages"
import { m } from "../../paraglide/messages.js"
import type { LanguageChange } from "./ChannelLanguages"
import type { ChannelDetail } from "./channelForm"

/** What can be done with one language; the default one can only be translated from. */
export function LanguageActions({
  code,
  channel,
  canWrite,
  isPending,
  onChange,
}: {
  code: string
  channel: ChannelDetail
  canWrite: boolean
  isPending: boolean
  onChange: (change: LanguageChange) => void
}) {
  if (code === channel.defaultLang) return null
  const language = languageName(code)
  const published = channel.langs.includes(code)
  const langs = channel.langs.filter((lang) => lang !== code)
  const unpublishedLangs = channel.unpublishedLangs.filter((lang) => lang !== code)

  async function makeDefault() {
    const ok = await prompt({
      title: m.make_language_default({ language }),
      description: m.make_language_default_hint(),
      confirmText: m.make_default(),
    })
    if (ok) onChange({ defaultLang: code })
  }
  async function remove() {
    const ok = await prompt({
      title: m.remove_language({ language }),
      description: m.remove_language_hint(),
      confirmText: m.remove_2(),
    })
    if (ok) onChange({ langs, unpublishedLangs })
  }

  return (
    <div className="flex justify-end gap-2">
      <Link
        to="/settings/translations"
        search={{ lang: code }}
        className={buttonVariants({ size: "small", variant: "secondary" })}
      >
        <Languages aria-hidden />
        {m.translate()}
      </Link>
      {canWrite ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              size="small"
              variant="secondary"
              disabled={isPending}
              aria-label={m.more_for({ name: language })}
            >
              {m.more()}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem
              onSelect={() =>
                onChange(
                  published
                    ? { langs, unpublishedLangs: [...unpublishedLangs, code] }
                    : { langs: [...langs, code], unpublishedLangs },
                )
              }
            >
              {published ? m.unpublish() : m.publish()}
            </DropdownMenuItem>
            <DropdownMenuItem disabled={!published} onSelect={() => void makeDefault()}>
              <Star aria-hidden />
              {m.make_default()}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => void remove()}>
              <Trash2 aria-hidden />
              {m.remove_2()}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </div>
  )
}
