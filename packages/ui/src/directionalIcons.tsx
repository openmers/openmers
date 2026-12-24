import {
  ArrowLeft as BaseArrowLeft,
  ChevronLeft as BaseChevronLeft,
  ChevronRight as BaseChevronRight,
  type LucideIcon,
  type LucideProps,
} from "lucide-react"
import { cn } from "./utils/cn"

/** Points the other way where the page reads from right to left. */
const directional = (Icon: LucideIcon) =>
  function DirectionalIcon({ className, ...props }: LucideProps) {
    return <Icon className={cn("rtl:-scale-x-100", className)} {...props} />
  }

export const ArrowLeft = directional(BaseArrowLeft)
export const ChevronLeft = directional(BaseChevronLeft)
export const ChevronRight = directional(BaseChevronRight)
