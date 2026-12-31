import { OFFER_PAGES, type OfferAudience, type OfferPage } from "@openmers/contract/offers"
import { Checkbox, Hint, Label, Textarea } from "@openmers/ui"
import { useId, useState } from "react"
import { ChoiceField } from "../../components/ChoiceField"
import { RecordListField } from "../../components/RecordListField"
import { m } from "../../paraglide/messages.js"

const PAGES: Record<OfferPage, string> = {
  home: m.offers_page_home(),
  product: m.offers_page_product(),
  collection: m.offers_page_collection(),
  cart: m.offers_page_cart(),
  other: m.offers_page_other(),
}

/** Who sees a sales tool, and on which pages. */
export function AudienceFields({
  value,
  onSet,
}: {
  value: OfferAudience
  onSet: (patch: Partial<OfferAudience>) => void
}) {
  const id = useId()
  return (
    <>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 font-medium text-sm">{m.offers_pages()}</legend>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {OFFER_PAGES.map((page) => (
            <div key={page} className="flex items-center gap-2">
              <Checkbox
                id={`${id}-${page}`}
                checked={value.pages.includes(page)}
                onCheckedChange={(checked) =>
                  onSet({
                    pages: OFFER_PAGES.filter((item) =>
                      item === page ? checked === true : value.pages.includes(item),
                    ),
                  })
                }
              />
              <Label htmlFor={`${id}-${page}`}>{PAGES[page]}</Label>
            </div>
          ))}
        </div>
        <Hint>{m.offers_pages_hint()}</Hint>
      </fieldset>
      <LinesField
        label={m.offers_paths()}
        hint={m.offers_paths_hint()}
        value={value.paths}
        onChange={(paths) => onSet({ paths })}
      />
      <LinesField
        label={m.offers_hidden_paths()}
        value={value.hiddenPaths}
        onChange={(hiddenPaths) => onSet({ hiddenPaths })}
      />
      <ChoiceField
        id={`${id}-device`}
        label={m.offers_device()}
        value={value.device}
        options={[
          { value: "all", label: m.offers_device_all() },
          { value: "desktop", label: m.desktop() },
          { value: "mobile", label: m.mobile() },
        ]}
        disabled={false}
        onChange={(device) => onSet({ device: device as OfferAudience["device"] })}
      />
      <ChoiceField
        id={`${id}-visitors`}
        label={m.offers_visitors()}
        value={value.visitors}
        options={[
          { value: "all", label: m.offers_visitors_all() },
          { value: "new", label: m.offers_visitors_new() },
          { value: "returning", label: m.offers_visitors_returning() },
        ]}
        disabled={false}
        onChange={(visitors) => onSet({ visitors: visitors as OfferAudience["visitors"] })}
      />
      <div className="flex flex-col gap-1">
        <RecordListField
          id={`${id}-countries`}
          label={m.countries()}
          type="country"
          value={value.countries.join(", ")}
          disabled={false}
          onChange={(text) => onSet({ countries: text.split(",").flatMap((c) => c.trim() || []) })}
        />
        <Hint>{m.offers_countries_hint()}</Hint>
      </div>
    </>
  )
}

const lines = (text: string) => text.split(/[\n,]/).flatMap((line) => line.trim() || [])

/** A list typed one per line, or with commas. */
function LinesField({
  label,
  hint,
  value,
  onChange,
}: {
  label: string
  hint?: string
  value: string[]
  onChange: (value: string[]) => void
}) {
  const id = useId()
  const [text, setText] = useState(value.join("\n"))
  const [shown, setShown] = useState(value)
  // the assistant changed it meanwhile
  if (shown !== value) {
    setShown(value)
    if (value.join() !== lines(text).join()) setText(value.join("\n"))
  }
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id}>{label}</Label>
      <Textarea
        id={id}
        rows={2}
        value={text}
        onChange={(event) => {
          setText(event.target.value)
          onChange(lines(event.target.value))
        }}
      />
      {hint ? <Hint>{hint}</Hint> : null}
    </div>
  )
}
