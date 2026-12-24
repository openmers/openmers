import { buttonVariants } from "@openmers/ui"
import { ChevronRight } from "@openmers/ui/icons"
import { Link } from "@tanstack/react-router"
import { useEffect, useRef, useState } from "react"
import { m } from "../../paraglide/messages.js"
import { type PolicyVariable, SOURCES } from "./policyRoles"

type Spot = { source: keyof typeof SOURCES; place: { top: number; left: number } }

/** An automated text as customers read it; a filled-in value leads to the setting it comes from. */
export function PolicyPreview({
  html,
  variables,
}: {
  html: string
  variables: readonly PolicyVariable[]
}) {
  const frame = useRef<HTMLElement>(null)
  const [spot, setSpot] = useState<Spot | null>(null)

  useEffect(() => {
    const box = frame.current
    if (!box) return
    const open = (event: Event) => {
      if (event instanceof KeyboardEvent && event.key !== "Enter" && event.key !== " ") return
      const target = event.target as Element
      if (target.closest("a")) return
      const value = target.closest<HTMLElement>("[data-variable]")
      const source = variables.find((item) => item.name === value?.dataset.variable)?.source
      if (!value || !source) return setSpot(null)
      event.preventDefault()
      const top = value.offsetTop + value.offsetHeight + 4
      // Never past the middle, so the button stays inside the box.
      setSpot({ source, place: { top, left: Math.min(value.offsetLeft, box.clientWidth / 2) } })
    }
    box.addEventListener("click", open)
    box.addEventListener("keydown", open)
    return () => {
      box.removeEventListener("click", open)
      box.removeEventListener("keydown", open)
    }
  }, [variables])

  return (
    <section
      ref={frame}
      aria-label={m.policy_text()}
      className="relative max-h-96 overflow-y-auto rounded-lg border bg-muted p-4 text-sm [&_[data-variable]]:cursor-pointer [&_[data-variable]]:underline [&_[data-variable]]:decoration-dotted [&_[data-variable]]:underline-offset-4 [&_h2]:pt-3 [&_h2]:text-lg [&_h2]:font-semibold [&_ol]:list-decimal [&_ol]:ps-5 [&_p]:py-1.5 [&_ul]:list-disc [&_ul]:ps-5"
    >
      {/* biome-ignore lint/security/noDangerouslySetInnerHtml: our own text; the server escapes every value in it */}
      <div dangerouslySetInnerHTML={{ __html: html }} />
      {spot ? (
        <div className="absolute z-10" style={spot.place}>
          {/* A new tab, so that an unsaved choice in the dialog is kept. */}
          <Link
            to={SOURCES[spot.source].to}
            target="_blank"
            className={buttonVariants({ size: "small" })}
          >
            {SOURCES[spot.source].label}
            <ChevronRight aria-hidden />
          </Link>
        </div>
      ) : null}
    </section>
  )
}
