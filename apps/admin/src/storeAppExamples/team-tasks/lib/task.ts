/** What a record of the type `task` holds. */
export type Task = { text: string; addedBy: string; addedAt: number; doneBy: string | null }

/** A task as the page gets it. */
export type ListedTask = Task & { key: string }
