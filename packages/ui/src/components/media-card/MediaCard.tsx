import type * as React from "react"
import { cn } from "../../utils/cn"

function MediaCard({ className, ...props }: React.ComponentProps<"article">) {
  return (
    <article
      data-slot="media-card"
      className={cn(
        "squircle flex min-w-0 flex-col rounded-(--radius-card) bg-card p-2 text-sm text-card-foreground shadow-(--elevation-card)",
        className,
      )}
      {...props}
    />
  )
}

/** The picture. Children fill it; a MediaCardBadge floats on top. */
function MediaCardMedia({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="media-card-media"
      className={cn(
        "squircle relative h-35 overflow-hidden rounded-(--radius-control) bg-muted [&>img]:size-full [&>img]:object-cover",
        className,
      )}
      {...props}
    />
  )
}

function MediaCardBadge({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="media-card-badge"
      className={cn(
        "squircle absolute start-2 top-2 flex h-7 items-center gap-1.5 rounded-(--radius-day) bg-black/57 ps-1.5 pe-2.25 text-xs font-medium text-white backdrop-blur-sm",
        className,
      )}
      {...props}
    />
  )
}

function MediaCardContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="media-card-content"
      className={cn("flex flex-1 flex-col gap-1 px-3 pt-3 pb-4", className)}
      {...props}
    />
  )
}

function MediaCardTitle({ className, ...props }: React.ComponentProps<"h3">) {
  return (
    <h3
      data-slot="media-card-title"
      className={cn("text-base/5 font-medium text-balance", className)}
      {...props}
    />
  )
}

function MediaCardDescription({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <p
      data-slot="media-card-description"
      className={cn("text-muted-foreground", className)}
      {...props}
    />
  )
}

/** Stays at the bottom, so buttons line up across a row of cards. */
function MediaCardActions({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="media-card-actions"
      className={cn("mt-auto flex gap-2 px-3 pb-3", className)}
      {...props}
    />
  )
}

export {
  MediaCard,
  MediaCardActions,
  MediaCardBadge,
  MediaCardContent,
  MediaCardDescription,
  MediaCardMedia,
  MediaCardTitle,
}
