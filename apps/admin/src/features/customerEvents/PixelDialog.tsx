import type { CustomerEvents, Pixel } from "@openmers/contract"
import { Button } from "@openmers/ui"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { SettingsDialog } from "../../components/SettingsDialog"
import { m } from "../../paraglide/messages.js"
import { PixelFields } from "./PixelFields"
import { newPixel, PIXEL_KINDS } from "./pixelKinds"
import { useSaveEvents } from "./useSaveEvents"

type Props = {
  events: CustomerEvents
  /** A saved pixel, else `kind` says which one to add. */
  saved?: Pixel
  kind?: Pixel["kind"]
  canWrite: boolean
}

export function PixelDialog({ events, saved, kind = "custom", canWrite }: Props) {
  const navigate = useNavigate()
  const [start] = useState(() => saved ?? newPixel(kind))
  const [pixel, setPixel] = useState(start)
  const save = useSaveEvents()
  const others = (events.pixels ?? []).filter(({ id }) => id !== start.id)
  const store = (pixels: Pixel[]) =>
    save.mutate(
      { ...events, pixels },
      {
        onSuccess: () => void navigate({ to: "/settings/customer-events", ignoreBlocker: true }),
      },
    )

  return (
    <SettingsDialog
      title={saved ? saved.name : m.add_3({ label: PIXEL_KINDS[kind] })}
      closeTo="/settings/customer-events"
      canSave={canWrite}
      dirty={JSON.stringify(pixel) !== JSON.stringify(start)}
      isPending={save.isPending}
      onSave={() =>
        store(
          saved
            ? (events.pixels ?? []).map((item) => (item.id === pixel.id ? pixel : item))
            : [...others, pixel],
        )
      }
      extra={
        saved ? (
          <Button type="button" variant="danger" onClick={() => store(others)}>
            {m.remove_2()}
          </Button>
        ) : null
      }
    >
      <PixelFields pixel={pixel} onChange={setPixel} />
    </SettingsDialog>
  )
}
