// Two-way sync between this device and the cloud backup. Records travel encrypted;
// when both sides changed the same record, the newest change wins.
export interface StoredRecord {
  id: string;
  collection: string;
  payload: string;
  updatedAt: number;
  deleted: boolean;
  dirty: 0 | 1;
}

export interface RemoteRow {
  id: string;
  collection: string;
  payload: string;
  updatedAt: number;
  deleted: boolean;
  seq: number;
}

export interface LocalPort {
  get(id: string): Promise<StoredRecord | undefined>;
  putMany(records: StoredRecord[]): Promise<void>;
  dirty(): Promise<StoredRecord[]>;
  /** Clears the "waiting to upload" flag, unless the record changed again meanwhile. */
  markClean(id: string, updatedAt: number): Promise<void>;
  cursor(): Promise<number>;
  setCursor(seq: number): Promise<void>;
}

export interface RemotePort {
  /** One page of rows with seq greater than `since`, lowest seq first. */
  pull(since: number): Promise<RemoteRow[]>;
  push(rows: Omit<RemoteRow, "seq">[]): Promise<void>;
}

export const PAGE_SIZE = 500;
const PUSH_CHUNK = 100;

export async function syncOnce(local: LocalPort, remote: RemotePort) {
  let cursor = await local.cursor();
  let pulled = 0;
  for (;;) {
    const rows = await remote.pull(cursor);
    if (rows.length === 0) break;
    const apply: StoredRecord[] = [];
    for (const row of rows) {
      cursor = Math.max(cursor, row.seq);
      const mine = await local.get(row.id);
      const remoteWins = !mine || mine.dirty === 0 || row.updatedAt > mine.updatedAt;
      if (!remoteWins) continue;
      const same =
        mine && mine.dirty === 0 && mine.payload === row.payload && mine.deleted === row.deleted;
      if (same) continue;
      apply.push({
        id: row.id,
        collection: row.collection,
        payload: row.payload,
        updatedAt: row.updatedAt,
        deleted: row.deleted,
        dirty: 0,
      });
    }
    await local.putMany(apply);
    await local.setCursor(cursor);
    pulled += apply.length;
    if (rows.length < PAGE_SIZE) break;
  }

  const waiting = await local.dirty();
  for (let i = 0; i < waiting.length; i += PUSH_CHUNK) {
    const chunk = waiting.slice(i, i + PUSH_CHUNK);
    await remote.push(
      chunk.map((r) => ({
        id: r.id,
        collection: r.collection,
        payload: r.payload,
        updatedAt: r.updatedAt,
        deleted: r.deleted,
      })),
    );
    for (const r of chunk) await local.markClean(r.id, r.updatedAt);
  }
  return { pulled, pushed: waiting.length };
}
