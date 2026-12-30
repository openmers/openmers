import { buttonVariants, Text } from "@openmers/ui"
import { QRCodeSVG } from "qrcode.react"
import { m } from "../../paraglide/messages.js"

/** Opens an address of Telegram on this device, or on the phone that scans the code. */
export function OpenInTelegram({ url, label }: { url: string; label: string }) {
  return (
    <div className="flex flex-col items-start gap-3">
      <a
        href={url}
        target="_blank"
        rel="noreferrer"
        className={buttonVariants({ variant: "secondary" })}
      >
        {label}
      </a>
      <div className="hidden flex-col gap-2 sm:flex">
        {/* Cameras read a dark code on white, also when the admin is dark. */}
        <div className="self-start rounded-md border bg-white p-3">
          <QRCodeSVG value={url} size={136} title={label} />
        </div>
        <Text size="small" className="text-muted-foreground">
          {m.tg_scan()}
        </Text>
      </div>
    </div>
  )
}
