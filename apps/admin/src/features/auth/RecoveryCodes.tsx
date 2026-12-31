import { Alert, Button, Text, toast } from "@openmers/ui"
import { Copy } from "@openmers/ui/icons"
import { m } from "../../paraglide/messages.js"

/** One-time codes for the day the phone is lost; the server shows them once. */
export function RecoveryCodes({ codes }: { codes: string[] }) {
  async function copy() {
    try {
      await navigator.clipboard.writeText(codes.join("\n"))
      toast.success(m.recovery_codes_copied())
    } catch {
      toast.error(m.copying_failed_select_the_codes_and_copy_them())
    }
  }
  return (
    <div className="flex flex-col gap-2">
      <Alert variant="warning">{m.keep_these_recovery_codes_somewhere_safe_not_on()}</Alert>
      <ul
        aria-label={m.recovery_codes()}
        className="grid grid-cols-2 gap-1 rounded-md bg-muted p-3"
      >
        {codes.map((code) => (
          <li key={code}>
            <Text size="small" className="font-mono">
              {code}
            </Text>
          </li>
        ))}
      </ul>
      <Button type="button" variant="secondary" size="small" className="self-start" onClick={copy}>
        <Copy aria-hidden />
        {m.copy_codes()}
      </Button>
    </div>
  )
}
