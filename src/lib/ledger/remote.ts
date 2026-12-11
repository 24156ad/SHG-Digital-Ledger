// Cloud side of the backup. Row-level rules mean an account only ever sees its own group.
import { supabase } from "@/integrations/supabase/client";
import { PAGE_SIZE, type RemotePort } from "./sync";

export function remotePort(userId: string): RemotePort {
  return {
    async pull(since) {
      const { data, error } = await supabase
        .from("ledger_records")
        .select("id, collection, payload, deleted, updated_at, seq")
        .gt("seq", since)
        .order("seq", { ascending: true })
        .limit(PAGE_SIZE);
      if (error) throw new Error(error.message);
      return data.map((r) => ({
        id: r.id,
        collection: r.collection,
        payload: r.payload,
        deleted: r.deleted,
        updatedAt: r.updated_at,
        seq: r.seq,
      }));
    },
    async push(rows) {
      const { error } = await supabase.from("ledger_records").upsert(
        rows.map((r) => ({
          user_id: userId,
          id: r.id,
          collection: r.collection,
          payload: r.payload,
          deleted: r.deleted,
          updated_at: r.updatedAt,
        })),
        { onConflict: "user_id,id" },
      );
      if (error) throw new Error(error.message);
    },
  };
}

/** The group id stored in this account's backup, if it holds one. */
export async function remoteGroupId(): Promise<string | null> {
  const { data, error } = await supabase
    .from("ledger_records")
    .select("payload")
    .eq("collection", "keyring")
    .eq("deleted", false)
    .limit(1);
  if (error) throw new Error(error.message);
  const payload = data[0]?.payload;
  if (!payload) return null;
  try {
    return (JSON.parse(payload) as { groupId?: string }).groupId ?? null;
  } catch {
    return null;
  }
}

export async function eraseRemote(): Promise<void> {
  const { error } = await supabase.from("ledger_records").delete().neq("id", "");
  if (error) throw new Error(error.message);
}
