import { Button, Container, Label, Textarea } from "@openmers/ui"
import { Upload } from "@openmers/ui/icons"
import { SettingsSection } from "../../components/SettingsPage"
import { m } from "../../paraglide/messages.js"
import { parseImport } from "./redirectsForm"

/** Bulk paste: one `from to` pair per line, imported with per-row results in a toast. */
export function RedirectImportForm({
  text,
  canImport,
  pending,
  onChange,
  onSubmit,
}: {
  text: string
  canImport: boolean
  pending: boolean
  onChange: (text: string) => void
  onSubmit: () => void
}) {
  const hasItems = parseImport(text).items.length > 0
  return (
    <SettingsSection title={m.import_redirects()}>
      <Container className="flex flex-col gap-2">
        <Label htmlFor="redirect-import">{m.one_pair_per_line()}</Label>
        <Textarea
          id="redirect-import"
          rows={5}
          placeholder={"/old /new\n/another /target"}
          value={text}
          disabled={!canImport}
          onChange={(event) => onChange(event.target.value)}
        />
        {canImport ? (
          <div className="flex justify-end">
            <Button
              type="button"
              variant="secondary"
              isLoading={pending}
              disabled={!hasItems}
              onClick={onSubmit}
            >
              <Upload aria-hidden />
              {m.import()}
            </Button>
          </div>
        ) : null}
      </Container>
    </SettingsSection>
  )
}
