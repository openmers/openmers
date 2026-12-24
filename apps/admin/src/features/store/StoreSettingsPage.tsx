import {
  Alert,
  Button,
  Container,
  Heading,
  Hint,
  Input,
  Label,
  Skeleton,
  Textarea,
  toast,
} from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { MediaPicker } from "../../components/MediaPicker"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { languageName, useShopLanguages } from "../../lib/languages"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { coverMediaOptions } from "../blog/postsForm"
import { StoreCompanyFields } from "./StoreCompanyFields"
import { StoreIdentity } from "./StoreIdentity"
import { StoreLock } from "./StoreLock"

type StoreSettings = {
  description: Record<string, string>
  address: string
  contactEmail: string
  legalName: string
  phone: string
  taxId: string
  logoMediaId: string | null
  logoUrl: string | null
}

/** Settings → Store details: what the shop says about itself, and whether visitors get in. */
export function StoreSettingsPage() {
  return (
    <div className="flex flex-col gap-3">
      <StoreDetails />
      <StoreLock />
    </div>
  )
}

/** What the storefront, documents and e-mails say about the shop. */
function StoreDetails() {
  const query = useQuery(rpc.admin.store.settings.get.queryOptions())

  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <Skeleton className="h-48 w-full" />

  return (
    <Container className="flex flex-col gap-4">
      <Heading level="h2">{m.store_details()}</Heading>
      <StoreIdentity />
      {/* Keyed by the server copy: an update reload restarts the form from saved values. */}
      <StoreSettingsForm key={JSON.stringify(query.data)} settings={query.data} />
    </Container>
  )
}

function StoreSettingsForm({ settings }: { settings: StoreSettings }) {
  const queryClient = useQueryClient()
  const { can } = usePermissions()
  const canSave = can("settings:write")
  const canReadMedia = can("media:read")
  const languages = useShopLanguages()
  const [description, setDescription] = useState(settings.description)
  const [address, setAddress] = useState(settings.address)
  const [contactEmail, setContactEmail] = useState(settings.contactEmail)
  const [company, setCompany] = useState({
    legalName: settings.legalName,
    phone: settings.phone,
    taxId: settings.taxId,
  })
  const [logoMediaId, setLogoMediaId] = useState(settings.logoMediaId ?? "")
  const described = languages.some(
    (lang) => (description[lang] ?? "") !== (settings.description[lang] ?? ""),
  )
  const dirty =
    described ||
    address !== settings.address ||
    contactEmail !== settings.contactEmail ||
    company.legalName !== settings.legalName ||
    company.phone !== settings.phone ||
    company.taxId !== settings.taxId ||
    logoMediaId !== (settings.logoMediaId ?? "")
  const media = useQuery({
    ...rpc.admin.media.list.queryOptions({ input: { limit: 50, mime: "image/" } }),
    enabled: canReadMedia,
  })
  const current =
    settings.logoMediaId && settings.logoUrl
      ? { publicId: settings.logoMediaId, url: settings.logoUrl }
      : null
  const options = coverMediaOptions(media.data?.items ?? [], current)

  const save = useMutation({
    mutationFn: () =>
      rpc.admin.store.settings.update({
        ...(described ? { description } : {}),
        address: address.trim(),
        contactEmail: contactEmail.trim(),
        legalName: company.legalName.trim(),
        phone: company.phone.trim(),
        taxId: company.taxId.trim(),
        // Only a changed logo is sent, so an unchanged (maybe since deleted) one is not re-checked.
        ...(logoMediaId !== (settings.logoMediaId ?? "")
          ? { logoMediaId: logoMediaId || null }
          : {}),
      }),
    onSuccess: () => {
      toast.success(m.store_details_saved())
      void queryClient.invalidateQueries({ queryKey: rpc.admin.store.settings.get.key() })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    save.mutate()
  }

  return (
    <form className="flex max-w-lg flex-col gap-3" onSubmit={submit} noValidate>
      <fieldset className="flex flex-col gap-3" disabled={!canSave || save.isPending}>
        {languages.map((lang) => (
          <div key={lang} className="flex flex-col gap-1">
            <Label htmlFor={`store-description-${lang}`}>
              {m.description_2({ detail: languages.length > 1 ? ` (${languageName(lang)})` : "" })}
            </Label>
            <Textarea
              id={`store-description-${lang}`}
              rows={2}
              maxLength={300}
              value={description[lang] ?? ""}
              onChange={(event) => setDescription({ ...description, [lang]: event.target.value })}
            />
          </div>
        ))}
        <Hint>{m.what_you_sell_in_a_sentence_or_two()}</Hint>
        <div className="flex flex-col gap-1">
          <Label htmlFor="store-contact-email">{m.contact_email()}</Label>
          <Input
            id="store-contact-email"
            type="email"
            maxLength={254}
            value={contactEmail}
            onChange={(event) => setContactEmail(event.target.value)}
          />
          <Hint>{m.shown_at_the_bottom_of_your_storefront_replies()}</Hint>
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="store-address">{m.store_address()}</Label>
          <Textarea
            id="store-address"
            rows={4}
            maxLength={1000}
            value={address}
            onChange={(event) => setAddress(event.target.value)}
          />
          <Hint>{m.shown_at_the_bottom_of_your_storefront_and()}</Hint>
        </div>
        <StoreCompanyFields value={company} onChange={setCompany} />
        {canReadMedia ? (
          <MediaPicker
            id="store-logo"
            label={m.logo()}
            value={logoMediaId}
            options={options}
            noneLabel={m.no_logo()}
            previewAlt={m.selected_logo()}
            previewClassName="object-contain"
            hint={m.shown_at_the_top_of_your_storefront_in()}
            canUpload={can("media:write")}
            onChange={setLogoMediaId}
          />
        ) : null}
      </fieldset>
      {canSave ? (
        <div className="flex justify-end">
          <Button type="submit" isLoading={save.isPending} disabled={!dirty}>
            {m.save()}
          </Button>
        </div>
      ) : null}
    </form>
  )
}
