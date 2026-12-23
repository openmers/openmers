import { type SQL, sql } from "drizzle-orm"
import { CROCKFORD_ALPHABET, PUBLIC_ID_BODY_LENGTH } from "./crockford"

/** A fresh `evt_` id per inserted row, for one statement that may write several jobs. */
export function rowEventId(): SQL {
  const char = sql.raw(`substr('${CROCKFORD_ALPHABET}', (random() & 31) + 1, 1)`)
  return sql.join(
    [sql`'evt_'`, ...Array.from({ length: PUBLIC_ID_BODY_LENGTH }, () => char)],
    sql` || `,
  )
}
