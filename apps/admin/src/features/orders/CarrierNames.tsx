// The carriers whose tracking page the server knows (`packages/core/src/lib/carriers.ts`).
const NAMES = [
  "Yurtiçi Kargo",
  "Aras Kargo",
  "MNG Kargo",
  "DHL eCommerce",
  "PTT Kargo",
  "Sürat Kargo",
  "UPS",
  "FedEx",
  "DHL",
  "USPS",
]

/** Suggestions of a carrier input; any other name may still be typed. */
export function CarrierNames({ id }: { id: string }) {
  return (
    <datalist id={id}>
      {NAMES.map((name) => (
        <option key={name} value={name} />
      ))}
    </datalist>
  )
}
