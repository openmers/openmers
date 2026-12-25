import { shop } from "@openmers/app"
import { Alert, Button, Text } from "@openmers/ui"
import { useState } from "react"
import type { Free } from "../functions/free"
import type { Held } from "../functions/hold"

const TEXTS = {
  en: {
    title: "Pick a time",
    none: "There is no free time in the next two weeks.",
    held: "is held for you for 15 minutes. Add it to your cart and check out.",
    taken: "Someone was faster. Please pick another time.",
  },
  tr: {
    title: "Saat seçin",
    none: "Önümüzdeki iki haftada boş saat yok.",
    held: "15 dakika boyunca sizin için ayrıldı. Sepete ekleyip siparişi tamamlayın.",
    taken: "Bu saati başkası aldı. Lütfen başka bir saat seçin.",
  },
}

export default function Pick({
  lang,
  product,
  loaded,
}: {
  lang: string
  product: { id: string }
  loaded: Free
}) {
  const t = lang.startsWith("tr") ? TEXTS.tr : TEXTS.en
  const [free, setFree] = useState(loaded)
  const [day, setDay] = useState<string>()
  const [value, setValue] = useState<string>()
  const [problem, setProblem] = useState<string>()
  const [busy, setBusy] = useState(false)

  async function pick(start: string) {
    setBusy(true)
    setProblem(undefined)
    try {
      const held = await shop.run<Held>("hold", { product: product.id, start, before: value })
      if ("value" in held) {
        setValue(held.value)
        shop.answer("slot", held.value)
      } else setProblem(t.taken)
      setFree(await shop.run<Free>("free", { product }))
    } catch (error) {
      setProblem((error as Error).message)
    } finally {
      setBusy(false)
    }
  }

  // an ordinary product shows nothing
  if (!free) return null
  const days = [...new Set(free.starts.map((start) => start.slice(0, 10)))]
  const shown = day && days.includes(day) ? day : days[0]
  const name = (date: string) =>
    new Date(`${date}T00:00:00Z`).toLocaleDateString(lang, {
      timeZone: "UTC",
      weekday: "short",
      day: "numeric",
      month: "short",
    })
  return (
    <div className="flex flex-col gap-3 p-1">
      <Text weight="plus">{t.title}</Text>
      {days.length === 0 ? <Text>{t.none}</Text> : null}
      <div className="flex flex-wrap gap-2">
        {days.map((date) => (
          <Button
            key={date}
            size="small"
            variant={date === shown ? "primary" : "secondary"}
            aria-pressed={date === shown}
            onClick={() => setDay(date)}
          >
            {name(date)}
          </Button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {free.starts
          .filter((start) => shown && start.startsWith(shown))
          .map((start) => (
            <Button
              key={start}
              size="small"
              variant="secondary"
              disabled={busy}
              onClick={() => pick(start)}
            >
              {start.slice(11)}
            </Button>
          ))}
      </div>
      {problem ? <Alert variant="error">{problem}</Alert> : null}
      {value ? (
        <Alert variant="success">
          {name(value.slice(0, 10))} {value.slice(11, 16)} {t.held}
        </Alert>
      ) : null}
    </div>
  )
}
