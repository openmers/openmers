import { Hint, Input, Label, Textarea, toast } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { languageName, useShopLanguages } from "../../lib/languages"
import { m } from "../../paraglide/messages.js"
import { StoreLogoField } from "./StoreLogoField"
import { StoreSectionForm } from "./StoreSectionForm"
import type { StoreSection, StoreSettings } from "./storeSections"

type TextName = "contactEmail" | "phone" | "address" | "legalName" | "taxId"
type Field = { name: TextName; label: string; hint: string; maxLength: number }

const FIELDS: Partial<Record<StoreSection, Field[]>> = {
  contact: [
    {
      name: "contactEmail",
      label: m.contact_email(),
      hint: m.shown_at_the_bottom_of_your_storefront_replies(),
      maxLength: 254,
    },
    {
      name: "phone",
      label: m.phone(),
      hint: m.printed_in_your_policies_leave_empty_to_hide(),
      maxLength: 200,
    },
  ],
  address: [
    {
      name: "address",
      label: m.store_address(),
      hint: m.shown_at_the_bottom_of_your_storefront_and(),
      maxLength: 1000,
    },
  ],
  company: [
    {
      name: "legalName",
      label: m.company_name(),
      hint: m.the_company_behind_the_shop_your_policies_and(),
      maxLength: 200,
    },
    {
      name: "taxId",
      label: m.tax_and_register_numbers(),
      hint: m.printed_in_your_policies_as_you_write_it(),
      maxLength: 200,
    },
  ],
}

type Draft = Partial<Pick<StoreSettings, TextName | "description" | "logoMediaId">>

/** The form of one part; only what was changed is sent, so the other parts are never touched. */
export function StoreDetailsForm({
  section,
  settings,
}: {
  section: Exclude<StoreSection, "access">
  settings: StoreSettings
}) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const languages = useShopLanguages()
  const [draft, setDraft] = useState<Draft>({})
  const names = Object.keys(draft) as (keyof Draft)[]
  const dirty = names.some((name) => JSON.stringify(draft[name]) !== JSON.stringify(settings[name]))
  const save = useMutation({
    mutationFn: () => rpc.admin.store.settings.update(draft),
    onSuccess: (next) => {
      toast.success(m.store_details_saved())
      queryClient.setQueryData(rpc.admin.store.settings.get.queryOptions().queryKey, next)
      void navigate({ to: "/settings/store", ignoreBlocker: true })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  const description = draft.description ?? settings.description

  return (
    <StoreSectionForm
      section={section}
      dirty={dirty}
      isPending={save.isPending}
      onSave={() => save.mutate()}
    >
      {FIELDS[section]?.map(({ name, label, hint, maxLength }) => {
        const Control = name === "address" ? Textarea : Input
        return (
          <div key={name} className="flex flex-col gap-1">
            <Label htmlFor={`store-${name}`}>{label}</Label>
            <Control
              id={`store-${name}`}
              {...(name === "contactEmail" ? { type: "email" } : {})}
              maxLength={maxLength}
              value={draft[name] ?? settings[name]}
              onChange={(event) => setDraft({ ...draft, [name]: event.target.value })}
            />
            <Hint>{hint}</Hint>
          </div>
        )
      })}
      {section === "description" ? (
        <>
          {languages.map((lang) => (
            <div key={lang} className="flex flex-col gap-1">
              <Label htmlFor={`store-description-${lang}`}>{languageName(lang)}</Label>
              <Textarea
                id={`store-description-${lang}`}
                rows={2}
                maxLength={300}
                dir="auto"
                lang={lang}
                value={description[lang] ?? ""}
                onChange={(event) =>
                  setDraft({ description: { ...description, [lang]: event.target.value } })
                }
              />
            </div>
          ))}
          <Hint>{m.what_you_sell_in_a_sentence_or_two()}</Hint>
        </>
      ) : null}
      {section === "logo" ? (
        <StoreLogoField
          settings={settings}
          value={draft.logoMediaId === undefined ? settings.logoMediaId : draft.logoMediaId}
          onChange={(logoMediaId) => setDraft({ logoMediaId })}
        />
      ) : null}
    </StoreSectionForm>
  )
}
