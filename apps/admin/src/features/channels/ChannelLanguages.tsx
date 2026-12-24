import {
  Badge,
  Container,
  Hint,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  toast,
} from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { LanguageLabel } from "../../components/LanguageLabel"
import { SettingsPage, SettingsSection } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { hasOwnTexts, languageName } from "../../lib/languages"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { AddLanguage } from "./AddLanguage"
import { type ChannelDetail, toUpdateInput, toValues } from "./channelForm"
import { LanguageActions } from "./LanguageActions"

export type LanguageChange = Partial<
  Pick<ChannelDetail, "defaultLang" | "langs" | "unpublishedLangs">
>

/** The channel's languages: which one is the default, which ones buyers see, adding and removing. */
export function ChannelLanguages({
  channel,
  page = false,
}: {
  channel: ChannelDetail
  /** On a page of its own, not as a part of the channel's. */
  page?: boolean
}) {
  const Frame = page ? SettingsPage : SettingsSection
  const queryClient = useQueryClient()
  const canWrite = usePermissions().can("channels:write")
  const { defaultLang, langs, unpublishedLangs } = channel
  const all = [...new Set([defaultLang, ...langs, ...unpublishedLangs])]
  const save = useMutation({
    mutationFn: (change: LanguageChange) =>
      rpc.admin.channels.update({
        ...toUpdateInput(channel, toValues(channel)),
        unpublishedLangs,
        ...change,
      }),
    onSuccess: () => toast.success(m.languages_saved()),
    onError: (error) => toast.error(toApiError(error).message),
    // every screen with a tab per language reads the list anew; a conflict needs the fresh version
    onSettled: () => queryClient.invalidateQueries(),
  })

  return (
    <Frame
      title={m.languages()}
      hint={m.languages_hint()}
      action={
        canWrite ? (
          <AddLanguage
            taken={all}
            isLoading={save.isPending}
            onAdd={(code) => save.mutate({ unpublishedLangs: [...unpublishedLangs, code] })}
          />
        ) : null
      }
    >
      <Container>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell>{m.language()}</TableHeaderCell>
              <TableHeaderCell>{m.status()}</TableHeaderCell>
              <TableHeaderCell />
            </TableRow>
          </TableHeader>
          <TableBody>
            {all.map((code) => (
              <TableRow key={code}>
                <TableCell className="whitespace-normal">
                  <span className="flex items-center gap-2">
                    <LanguageLabel code={code} />
                    {code === defaultLang ? <Badge>{m.default()}</Badge> : null}
                  </span>
                  {hasOwnTexts(code) ? null : (
                    <Hint>{m.language_without_own_texts({ language: languageName(code) })}</Hint>
                  )}
                </TableCell>
                <TableCell>
                  {langs.includes(code) ? (
                    <Badge color="green">{m.published()}</Badge>
                  ) : (
                    <Badge>{m.not_published()}</Badge>
                  )}
                </TableCell>
                <TableCell>
                  <LanguageActions
                    code={code}
                    channel={channel}
                    canWrite={canWrite}
                    isPending={save.isPending}
                    onChange={save.mutate}
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Container>
    </Frame>
  )
}
