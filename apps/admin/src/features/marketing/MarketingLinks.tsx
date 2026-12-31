import { Button, Hint, IconButton, Input, Label, Text, toast } from "@openmers/ui"
import { Copy, Download, Plus, X } from "@openmers/ui/icons"
import { QRCodeCanvas } from "qrcode.react"
import { useRef } from "react"
import { useShopUrl } from "../../lib/useShopUrl"
import { m } from "../../paraglide/messages.js"

export type LinkRow = { key: string; code?: string; path: string; source: string }

/** Where a pasted address of the shop leads; anything else stays as it was typed. */
function pathOf(typed: string, shop: string): string {
  const text = typed.trim()
  return text.startsWith(`${shop}/`) || text === shop ? text.slice(shop.length) || "/" : text
}

/** A link that works already: its address to share, and the same as a QR code for print. */
function SharedLink({ code, source }: { code: string; source: string }) {
  const address = `${useShopUrl()}/s/${code}`
  const canvas = useRef<HTMLCanvasElement>(null)
  function download() {
    const anchor = document.createElement("a")
    anchor.href = canvas.current?.toDataURL("image/png") ?? ""
    anchor.download = `qr-${source || "link"}-${code}.png`
    anchor.click()
  }
  return (
    <div className="flex flex-wrap items-center gap-3">
      <QRCodeCanvas
        ref={canvas}
        value={address}
        size={1024}
        marginSize={2}
        title={m.qr_code_of({ name: source })}
        className="max-h-16 max-w-16 rounded-md border"
      />
      <Text size="small" className="min-w-0 break-all">
        {address}
      </Text>
      <div className="flex gap-2">
        <Button
          type="button"
          size="small"
          variant="secondary"
          onClick={async () => {
            await navigator.clipboard.writeText(address)
            toast.success(m.link_copied())
          }}
        >
          <Copy />
          {m.copy_link()}
        </Button>
        <Button type="button" size="small" variant="secondary" onClick={download}>
          <Download aria-hidden />
          {m.download_qr_code()}
        </Button>
      </div>
    </div>
  )
}

/** The short links of a campaign: one for each place it is shared, so the report can tell them apart. */
export function MarketingLinks({
  value,
  onChange,
}: {
  value: LinkRow[]
  onChange: (links: LinkRow[]) => void
}) {
  const shop = useShopUrl()
  const change = (key: string, part: Partial<LinkRow>) =>
    onChange(value.map((link) => (link.key === key ? { ...link, ...part } : link)))
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <Label>{m.links_to_share()}</Label>
        <Hint>{m.links_to_share_hint()}</Hint>
      </div>
      {value.map((link) => (
        <div key={link.key} className="flex flex-col gap-3 rounded-lg border p-4">
          <div className="flex items-end gap-3">
            <div className="grid flex-1 gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1">
                <Label htmlFor={`source-${link.key}`}>{m.shared_on()}</Label>
                <Input
                  id={`source-${link.key}`}
                  maxLength={100}
                  value={link.source}
                  placeholder="instagram"
                  onChange={(event) => change(link.key, { source: event.target.value })}
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor={`path-${link.key}`}>{m.opens_page()}</Label>
                <Input
                  id={`path-${link.key}`}
                  maxLength={500}
                  value={link.path}
                  placeholder="/products/…"
                  onChange={(event) => change(link.key, { path: pathOf(event.target.value, shop) })}
                />
              </div>
            </div>
            <IconButton
              type="button"
              variant="transparent"
              aria-label={m.remove({ name: link.source || link.path })}
              onClick={() => onChange(value.filter((item) => item.key !== link.key))}
            >
              <X />
            </IconButton>
          </div>
          {link.code ? (
            <SharedLink code={link.code} source={link.source} />
          ) : (
            <Hint>{m.link_ready_after_save()}</Hint>
          )}
        </div>
      ))}
      <Button
        type="button"
        size="small"
        variant="secondary"
        className="self-start"
        onClick={() => onChange([...value, { key: crypto.randomUUID(), path: "/", source: "" }])}
      >
        <Plus aria-hidden />
        {m.add_link()}
      </Button>
    </div>
  )
}
