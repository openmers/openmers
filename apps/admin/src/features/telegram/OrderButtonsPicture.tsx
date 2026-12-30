import { Text } from "@openmers/ui"
import { m } from "../../paraglide/messages.js"

/** What the buttons look like in Telegram: under a new order, and after a press on the first one. */
export function OrderButtonsPicture() {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Chat title={m.tg_pic_first()} rows={[m.tg_pic_open(), m.tg_pic_change()]} pressed={1} />
      <Chat
        title={m.tg_pic_then()}
        rows={[m.tg_pic_open(), m.tg_pic_ship(), m.tg_pic_cancel(), m.tg_pic_back()]}
      />
    </div>
  )
}

function Chat({ title, rows, pressed }: { title: string; rows: string[]; pressed?: number }) {
  return (
    <figure className="flex min-w-0 flex-col gap-2">
      <figcaption>
        <Text size="small" weight="plus">
          {title}
        </Text>
      </figcaption>
      <div className="flex flex-1 flex-col gap-1 rounded-lg border bg-muted p-4 text-sm">
        <div className="flex flex-col gap-2 rounded-lg bg-card p-3 shadow-xs">
          <strong className="font-medium">{m.tg_pic_order()}</strong>
          <span>{m.tg_pic_product()}</span>
          <span>{m.tg_pic_status()}</span>
        </div>
        {rows.map((label, i) => (
          <span
            key={label}
            className={
              i === pressed
                ? "rounded-lg bg-card p-2 text-center font-medium ring-2 ring-info-border"
                : "rounded-lg bg-card p-2 text-center"
            }
          >
            {label}
          </span>
        ))}
      </div>
    </figure>
  )
}
