import { customerChannels, customers } from "@openmers/db"
import { type SQL, sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../../platform"

/** Customers of the channel, within the admin's record policy. */
export async function countCustomers(
  p: Pick<Platform, "batch">,
  input: { channelId: number; scoped?: SQL },
): Promise<number> {
  const [rows = []] = await p.batch([
    sqlStatement(sql`SELECT count(*) AS n FROM ${customers} WHERE EXISTS (SELECT 1 FROM ${customerChannels}
      WHERE ${customerChannels.customerId} = ${customers.id}
        AND ${customerChannels.channelId} = ${input.channelId}) AND ${input.scoped ?? sql`1 = 1`}`),
  ])
  return Number(rows[0]?.n ?? 0)
}
