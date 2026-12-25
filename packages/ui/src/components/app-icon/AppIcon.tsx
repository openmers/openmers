import type { LucideIcon } from "lucide-react"
import { useId } from "react"
import { cn } from "../../utils/cn"

/** Light, main and deep shade of each color. */
const SHADES = {
  orange: ["#ffb03a", "#ff6a00", "#e03a10"],
  red: ["#ff8a78", "#f0353a", "#b3123a"],
  pink: ["#ff9ec4", "#ee3f8b", "#b41a72"],
  purple: ["#b99cff", "#7a4df0", "#4b25c0"],
  blue: ["#6fc0ff", "#1f7bf2", "#1b46c4"],
  teal: ["#5fe0d2", "#0ea5a0", "#0a6b80"],
  green: ["#86e07c", "#22a84c", "#0c7446"],
  yellow: ["#ffdf5a", "#f7ac00", "#d57a00"],
  gray: ["#a9b4c4", "#5f6c80", "#343e50"],
} as const

export type AppIconColor = keyof typeof SHADES

/** The glossy tile of an app with a white sign on it. Decorative: the name of the app stands beside it. */
export function AppIcon({
  icon: Icon,
  color,
  className,
}: {
  icon: LucideIcon
  color: AppIconColor
  className?: string
}) {
  const id = useId()
  const ref = (name: string) => `url(#${id}${name})`
  const [light, main, deep] = SHADES[color]
  return (
    <svg
      data-slot="app-icon"
      aria-hidden="true"
      viewBox="0 0 100 100"
      className={cn("size-10 shrink-0", className)}
    >
      <defs>
        <linearGradient id={`${id}rim`} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#fff" />
          <stop offset="0.35" stopColor={light} />
          <stop offset="1" stopColor={main} />
        </linearGradient>
        <linearGradient id={`${id}face`} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor={light} />
          <stop offset="0.45" stopColor={main} />
          <stop offset="1" stopColor={deep} />
        </linearGradient>
        <radialGradient id={`${id}shine`} cx="0.12" cy="0.08" r="0.42">
          <stop stopColor="#fff" stopOpacity="0.95" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <linearGradient
          id={`${id}sign`}
          gradientUnits="userSpaceOnUse"
          x1="0"
          y1="2"
          x2="0"
          y2="22"
        >
          <stop offset="0.3" stopColor="#fff" />
          <stop offset="1" stopColor={light} />
        </linearGradient>
        <clipPath id={`${id}clip`}>
          <rect x="4" y="4" width="92" height="92" rx="25" />
        </clipPath>
        <filter id={`${id}drop`} x="-20%" y="-20%" width="140%" height="150%">
          <feDropShadow dx="0" dy="2.5" stdDeviation="2" floodColor={deep} floodOpacity="0.75" />
        </filter>
      </defs>
      <rect x="1" y="1" width="98" height="98" rx="28" fill={ref("rim")} />
      <g clipPath={ref("clip")}>
        <rect width="100" height="100" fill={ref("face")} />
        <path d="M0 0H70C35 12 12 34 4 62H0Z" fill="#fff" opacity="0.16" />
        <path d="M100 58C80 84 36 74 4 88V100H100Z" fill="#fff" opacity="0.1" />
        <rect width="100" height="100" fill={ref("shine")} />
      </g>
      <rect
        x="4.75"
        y="4.75"
        width="90.5"
        height="90.5"
        rx="24.25"
        fill="none"
        stroke="#fff"
        strokeWidth="1.5"
        opacity="0.45"
      />
      <g filter={ref("drop")}>
        <Icon x="20" y="20" size={60} strokeWidth={2.6} color={ref("sign")} />
      </g>
    </svg>
  )
}
