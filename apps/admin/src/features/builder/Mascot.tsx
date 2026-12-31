import { cn } from "@openmers/ui"
import face from "../../assets/mascot.png"

/** The face of the assistant: it floats, blinks and glances about, faster while it thinks. Decorative. */
export function Mascot({ thinking = false, className }: { thinking?: boolean; className: string }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className={cn("overflow-visible", className)}>
      <g className="animate-float motion-reduce:animate-none">
        <image href={face} width="100" height="100" />
        <g
          className={cn(
            "motion-reduce:animate-none",
            thinking ? "animate-ponder" : "animate-glance",
          )}
        >
          {/* the eyes close toward the middle, which is this group's own zero */}
          <g transform="translate(50 61)">
            <g className="animate-blink fill-white motion-reduce:animate-none">
              <rect x="-18" y="-11" width="11" height="22" rx="5.5" />
              <rect x="7" y="-11" width="11" height="22" rx="5.5" />
            </g>
          </g>
        </g>
      </g>
    </svg>
  )
}
