import {
  buttonVariants,
  MediaCard,
  MediaCardActions,
  MediaCardBadge,
  MediaCardContent,
  MediaCardDescription,
  MediaCardMedia,
  MediaCardTitle,
  ProgressRing,
} from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import abroad from "../../assets/goals/abroad.svg"
import conversion from "../../assets/goals/conversion.svg"
import returning from "../../assets/goals/returning.svg"
import { rpc } from "../../lib/api"
import { m } from "../../paraglide/messages.js"

type Goal = Awaited<ReturnType<typeof rpc.admin.onboarding.goals>>["goals"][number]

const GOALS: Record<Goal["key"], { title: string; about: string; image: string }> = {
  conversion: { title: m.goal_conversion(), about: m.goal_conversion_about(), image: conversion },
  abroad: { title: m.goal_abroad(), about: m.goal_abroad_about(), image: abroad },
  returning: { title: m.goal_returning(), about: m.goal_returning_about(), image: returning },
}

const TASKS = {
  promotion: { label: m.create_a_promotion(), to: "/promotions/new" },
  cart_reminder: { label: m.turn_on_cart_reminders(), to: "/settings/cart-reminder" },
  welcome_mail: { label: m.turn_on_the_welcome_mail(), to: "/automations" },
  language: { label: m.add_another_language(), to: "/settings/languages" },
  market: { label: m.open_another_market(), to: "/settings/markets" },
  currency: { label: m.add_prices_in_another_currency(), to: "/settings/prices" },
  group: { label: m.make_a_customer_group(), to: "/customers/groups" },
  campaign: { label: m.send_an_email_campaign(), to: "/campaigns" },
  win_back_mail: { label: m.turn_on_the_win_back_mail(), to: "/automations" },
} as const satisfies Record<Goal["tasks"][number]["key"], { label: string; to: string }>

/** Ways to grow, each with how far the shop is and its next task; a finished one goes away. */
export function HomeGoals() {
  const { data } = useQuery(rpc.admin.onboarding.goals.queryOptions())
  return (
    <div className="grid gap-4 empty:hidden sm:grid-cols-2 lg:grid-cols-3">
      {data?.goals.map(({ key, tasks }) => {
        const next = tasks.find((task) => !task.done)
        if (!next) return null
        const done = tasks.filter((task) => task.done).length
        const { title, about, image } = GOALS[key]
        const { label, to } = TASKS[next.key]
        return (
          <MediaCard key={key}>
            <MediaCardMedia>
              <img src={image} alt="" />
              <MediaCardBadge>
                <ProgressRing value={done} max={tasks.length} aria-label={title} />
                {m.done_of_total_tasks_completed({ done, total: tasks.length })}
              </MediaCardBadge>
            </MediaCardMedia>
            <MediaCardContent>
              <MediaCardTitle>{title}</MediaCardTitle>
              <MediaCardDescription>{about}</MediaCardDescription>
            </MediaCardContent>
            <MediaCardActions>
              <Link to={to} className={buttonVariants({ variant: "secondary" })}>
                {label}
              </Link>
            </MediaCardActions>
          </MediaCard>
        )
      })}
    </div>
  )
}
