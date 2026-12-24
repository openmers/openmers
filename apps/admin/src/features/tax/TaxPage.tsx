import { SettingsPage, SettingsSection } from "../../components/SettingsPage"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { ExternalTaxSection } from "./ExternalTaxSection"
import { TaxPresets } from "./TaxPresets"
import { TaxRates } from "./TaxRates"

/** Settings → Tax: current zone rates, country presets and the outside tax service. */
export function TaxPage() {
  const canWrite = usePermissions().canGlobal("settings:write")
  return (
    <SettingsPage title={m.tax()} hint={canWrite ? null : m.requires_access_to_all_channels()}>
      <SettingsSection title={m.tax_rates()}>
        <TaxRates canWrite={canWrite} />
      </SettingsSection>
      <TaxPresets canWrite={canWrite} />
      <ExternalTaxSection />
    </SettingsPage>
  )
}
