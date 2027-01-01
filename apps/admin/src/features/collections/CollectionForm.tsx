import {
  Alert,
  Button,
  Container,
  Hint,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  Text,
} from "@openmers/ui"
import { type FormEvent, type ReactNode, useState } from "react"
import { CoverImage } from "../../components/media/CoverImage"
import { SearchListing } from "../../components/SearchListing"
import { useSlugs } from "../../components/SlugInput"
import { firstLanguage, useShopLanguages } from "../../lib/languages"
import { m } from "../../paraglide/messages.js"
import { type ChannelOption, ChannelsField } from "../channels/ChannelsField"
import { PageColumns } from "../shell/PageColumns"
import { pageStackClass } from "../shell/PageContainer"
import { CollectionLook } from "./CollectionLook"
import { CollectionTranslationFields, renameTranslation } from "./CollectionTranslationFields"
import type {
  CollectionErrors,
  CollectionFormValues,
  InheritedFilterGroup,
} from "./collectionsForm"
import { inheritedFilterGroups } from "./collectionsForm"

export type ParentOption = { publicId: string; label: string }

/** Controlled collection fields; the caller validates against the mirrored contract rules. */
export function CollectionForm({
  mode,
  values,
  errors,
  imageUrl,
  canSave,
  pending,
  parents,
  inheritedFilters = [],
  channels,
  channelIds,
  onChange,
  onChannelChange,
  onSubmit,
  ruleEditor,
  heading,
  titleAction,
  mainExtra,
  children,
}: {
  mode: "create" | "edit"
  values: CollectionFormValues
  errors: CollectionErrors
  /** Address of the stored image. */
  imageUrl?: string | null
  canSave: boolean
  pending: boolean
  parents: ParentOption[]
  /** Ancestors whose filters this collection inherits; empty when there is none. */
  inheritedFilters?: InheritedFilterGroup[]
  /** `undefined` when the admin cannot list channels; the section is then hidden. */
  channels?: ChannelOption[]
  channelIds: string[]
  onChange: (values: CollectionFormValues) => void
  onChannelChange: (channelIds: string[]) => void
  onSubmit: () => void
  /** Optional membership section, e.g. the rule editor on the create form. */
  ruleEditor?: ReactNode
  /** Name of the page for those who cannot see it; the title field shows it to others. */
  heading: string
  /** What can be done with the record, at the end of the title's line. */
  titleAction?: ReactNode
  /** Main-column cards below the form card. */
  mainExtra?: ReactNode
  children?: ReactNode
}) {
  const languages = useShopLanguages()
  const [lang, setLang] = useState(() => firstLanguage(values.translations, languages))
  const slugs = useSlugs(
    values.translations,
    values.translations.map((entry) => entry.name),
  )
  const item = values.translations.find((entry) => entry.lang === lang) ?? values.translations[0]

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onSubmit()
  }

  const inherited = inheritedFilterGroups(inheritedFilters)

  return (
    <PageColumns
      main={
        <>
          <h1 className="sr-only">{heading}</h1>
          <CoverImage
            label={m.image()}
            hint={m.collection_image_hint()}
            value={values.imageMediaId}
            stored={
              values.imageMediaId && imageUrl ? { id: values.imageMediaId, url: imageUrl } : null
            }
            disabled={!canSave}
            onChange={(imageMediaId) => onChange({ ...values, imageMediaId })}
          />
          <form className={pageStackClass} onSubmit={submit} noValidate>
            {errors.form ? <Alert variant="error">{errors.form}</Alert> : null}
            <fieldset className="flex flex-col gap-3" disabled={!canSave}>
              <CollectionTranslationFields
                values={values}
                errors={errors}
                onChange={onChange}
                lang={lang}
                onLangChange={setLang}
                slugs={slugs}
                titleAction={titleAction}
              />
            </fieldset>

            <Container className="flex flex-col gap-4">
              <fieldset className="flex flex-col gap-3" disabled={!canSave}>
                {ruleEditor}

                <div className="flex flex-col gap-1">
                  <Label htmlFor="parentId">{m.parent_collection()}</Label>
                  <Select
                    value={values.parentId === "" ? "__root__" : values.parentId}
                    onValueChange={(parentId) =>
                      onChange({ ...values, parentId: parentId === "__root__" ? "" : parentId })
                    }
                  >
                    <SelectTrigger id="parentId">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__root__">{m.no_parent_root()}</SelectItem>
                      {parents.map((parent) => (
                        <SelectItem key={parent.publicId} value={parent.publicId}>
                          {parent.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {values.parentId !== "" ? (
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center gap-2">
                      <Switch
                        id="inheritFilters"
                        checked={values.inheritFilters}
                        onCheckedChange={(checked) =>
                          onChange({ ...values, inheritFilters: checked })
                        }
                      />
                      <Label htmlFor="inheritFilters">{m.inherit_filters_from_parent()}</Label>
                    </div>
                    {values.inheritFilters ? (
                      <div className="flex flex-col gap-2 rounded-lg border border-border bg-card p-3">
                        {inherited.length === 0 ? (
                          <Text size="small">
                            {m.no_filters_to_inherit_from_this_parent_chain()}
                          </Text>
                        ) : (
                          inherited.map((group) => (
                            <div key={group.parentId} className="flex flex-col gap-1">
                              <Text size="small" weight="plus">
                                {m.inherited_from({ parentName: group.parentName })}
                              </Text>
                              <ul className="list-disc ps-5 text-sm">
                                {group.labels.map((label) => (
                                  <li key={`${group.parentId}-${label}`}>{label}</li>
                                ))}
                              </ul>
                            </div>
                          ))
                        )}
                        <Hint>{m.products_must_match_this_collections_own_filters_and()}</Hint>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                <div className="flex flex-col gap-1">
                  <Label htmlFor="position">{m.position()}</Label>
                  <Input
                    id="position"
                    inputMode="numeric"
                    value={values.position}
                    aria-invalid={errors.position ? true : undefined}
                    onChange={(event) => onChange({ ...values, position: event.target.value })}
                  />
                  {errors.position ? (
                    <Hint variant="error">{errors.position}</Hint>
                  ) : (
                    <Hint>{m.lower_numbers_come_first()}</Hint>
                  )}
                </div>
              </fieldset>

              {channels ? (
                <ChannelsField
                  channels={channels}
                  value={channelIds}
                  noun={m.collection_2()}
                  disabled={!canSave}
                  onChange={onChannelChange}
                />
              ) : null}
            </Container>
            {item ? (
              <SearchListing
                key={item.lang}
                section="collections"
                item={item}
                text={item.description}
                slugs={slugs}
                disabled={!canSave}
                onChange={(patch) =>
                  renameTranslation(values, onChange, values.translations.indexOf(item), patch)
                }
              />
            ) : null}
            <div className="flex items-center justify-end gap-2">
              {children}
              {canSave ? (
                <Button type="submit" isLoading={pending}>
                  {mode === "create" ? m.create() : m.save()}
                </Button>
              ) : null}
            </div>
          </form>
          {mainExtra}
        </>
      }
      aside={
        <>
          <CollectionLook values={values} canSave={canSave} onChange={onChange} />
        </>
      }
    />
  )
}
