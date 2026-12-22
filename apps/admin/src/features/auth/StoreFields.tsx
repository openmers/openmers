import { COUNTRY_CODES } from "@openmers/contract/countries"
import {
  Alert,
  Heading,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
} from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { CURRENCIES, currencyOf } from "./currencies"

const languages = [
  { value: "en", label: "English" },
  { value: "tr", label: "Türkçe" },
]
const regionNames = new Intl.DisplayNames(["en"], { type: "region" })
const currencyNames = new Intl.DisplayNames(["en"], { type: "currency" })
const countries = COUNTRY_CODES.map((code) => ({
  value: code,
  label: regionNames.of(code) ?? code,
})).sort((a, b) => a.label.localeCompare(b.label))
const currencies = CURRENCIES.map((code) => ({
  value: code,
  label: `${code} (${currencyNames.of(code) ?? code})`,
}))

/** Country of the browser's language setting, e.g. `US` for `en-US`: a first guess to correct. */
function browserCountry(): string {
  const region = new Intl.Locale(navigator.language).region
  return region && COUNTRY_CODES.includes(region) ? region : "US"
}

/** The country's main language when the storefront speaks it, else English. */
function languageOf(country: string): string {
  const main = new Intl.Locale(`und-${country}`).maximize().language
  return languages.some((language) => language.value === main) ? main : "en"
}

function timezones(browser: string): string[] {
  // `supportedValuesOf` omits aliases such as `UTC` in some engines, so both are added explicitly.
  return [...new Set([browser, "UTC", ...Intl.supportedValuesOf("timeZone")])]
}

function StoreSelect({
  name,
  label,
  defaultValue,
  value,
  onValueChange,
  options,
}: {
  name: string
  label: string
  defaultValue?: string
  value?: string
  onValueChange?: (value: string) => void
  options: { value: string; label: string }[]
}) {
  return (
    <div className="flex flex-col gap-1">
      <Label id={`${name}-label`}>{label}</Label>
      <Select name={name} defaultValue={defaultValue} value={value} onValueChange={onValueChange}>
        <SelectTrigger aria-labelledby={`${name}-label`}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

/** Setup: the store's name, country, currency, language, timezone and tax display. */
export function StoreFields() {
  const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const [country, setCountry] = useState(browserCountry)
  const [currency, setCurrency] = useState(() => currencyOf(country))
  const [lang, setLang] = useState(() => languageOf(country))
  // null = not touched: follows the country's preset
  const [taxChoice, setTaxChoice] = useState<boolean | null>(null)
  const taxCountries = useQuery(rpc.admin.setup.taxCountries.queryOptions())
  const preset = taxCountries.data?.taxCountries.find((row) => row.country === country)

  function pickCountry(next: string) {
    setCountry(next)
    setCurrency(currencyOf(next))
    setLang(languageOf(next))
    setTaxChoice(null)
  }

  return (
    <div className="flex flex-col gap-3">
      <Heading level="h3">Store</Heading>
      {taxCountries.error ? (
        <Alert variant="error">{toApiError(taxCountries.error).message}</Alert>
      ) : null}
      <div className="flex flex-col gap-1">
        <Label htmlFor="storeName">Store name</Label>
        <Input
          id="storeName"
          name="storeName"
          maxLength={100}
          autoComplete="organization"
          required
        />
      </div>
      <StoreSelect
        name="country"
        label="Country"
        value={country}
        onValueChange={pickCountry}
        options={countries}
      />
      <StoreSelect
        name="currency"
        label="Currency"
        value={currency}
        onValueChange={setCurrency}
        options={currencies}
      />
      <StoreSelect
        name="lang"
        label="Language"
        value={lang}
        onValueChange={setLang}
        options={languages}
      />
      <StoreSelect
        name="timezone"
        label="Timezone"
        defaultValue={browserZone}
        options={timezones(browserZone).map((tz) => ({ value: tz, label: tz }))}
      />
      <div className="flex items-center gap-2">
        <Switch
          id="pricesIncludeTax"
          name="pricesIncludeTax"
          value="true"
          checked={taxChoice ?? preset?.pricesIncludeTax ?? false}
          onCheckedChange={setTaxChoice}
        />
        <Label htmlFor="pricesIncludeTax">Prices include tax</Label>
      </div>
    </div>
  )
}
