import { Alert, Button, Text, toast } from "@openmers/ui"

/** One-time codes for the day the phone is lost; the server shows them once. */
export function RecoveryCodes({ codes }: { codes: string[] }) {
  async function copy() {
    try {
      await navigator.clipboard.writeText(codes.join("\n"))
      toast.success("Recovery codes copied")
    } catch {
      toast.error("Copying failed; select the codes and copy them yourself")
    }
  }
  return (
    <div className="flex flex-col gap-2">
      <Alert variant="warning">
        Keep these recovery codes somewhere safe, not on the same phone. Each works once, and they
        are not shown again.
      </Alert>
      <ul aria-label="Recovery codes" className="grid grid-cols-2 gap-1 rounded-md bg-muted p-3">
        {codes.map((code) => (
          <li key={code}>
            <Text size="small" className="font-mono">
              {code}
            </Text>
          </li>
        ))}
      </ul>
      <Button type="button" variant="secondary" size="small" className="self-start" onClick={copy}>
        Copy codes
      </Button>
    </div>
  )
}
