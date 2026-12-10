import { sql } from "drizzle-orm";
import { db } from "@/lib/db";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Allocates a monotonic cursor. The advisory lock keeps cursor allocation in
 * commit order, which is what pull and shared-note visibility depend on.
 */
export async function nextSyncSeq(tx: Transaction) {
  // A single global lock keeps cursor allocation in commit order across all
  // users. Per-user locks let a later sequence commit first and make a pull
  // skip a shared note update permanently.
  await tx.execute(sql`select pg_advisory_xact_lock(137462, 982341)`);
  const result = (await tx.execute(
    sql`select nextval('sync_seq') as value`,
  )) as unknown as {
    rows?: Array<{ value?: string | number }>;
  };
  const value = result.rows?.[0]?.value;
  if (value == null) throw new Error("Could not allocate a sync cursor.");
  return Number(value);
}
