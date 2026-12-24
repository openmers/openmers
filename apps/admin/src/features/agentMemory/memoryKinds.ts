import type { rpc } from "../../lib/api"
import { m } from "../../paraglide/messages.js"

export type MemoryItem = Awaited<ReturnType<typeof rpc.admin.agentMemory.list>>["items"][number]
export type MemoryKind = MemoryItem["kind"]

type Texts = { title: string; hint: string; empty: string; add: string; write: string }

export const MEMORY_KINDS: Record<MemoryKind, Texts> = {
  fact: {
    title: m.facts(),
    hint: m.background_the_agent_should_know_about_the_store(),
    empty: m.no_facts_yet(),
    add: m.add_fact(),
    write: m.write_a_fact(),
  },
  rule: {
    title: m.rules(),
    hint: m.policies_the_agent_must_respect_when_acting(),
    empty: m.no_rules_yet(),
    add: m.add_rule(),
    write: m.write_a_rule(),
  },
  note: {
    title: m.notes(),
    hint: m.anything_else_the_agent_should_keep_in_mind(),
    empty: m.no_notes_yet(),
    add: m.add_note(),
    write: m.write_a_note(),
  },
}

export const isMemoryKind = (value: string): value is MemoryKind =>
  Object.hasOwn(MEMORY_KINDS, value)
