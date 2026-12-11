// On-device storage (IndexedDB). Works with no internet.
import { openDB, type IDBPDatabase } from "idb";
import type { LocalPort, StoredRecord } from "./sync";

let dbPromise: Promise<IDBPDatabase> | null = null;

function db() {
  dbPromise ??= openDB("sakhi-khata", 1, {
    upgrade(d) {
      const store = d.createObjectStore("records", { keyPath: "id" });
      store.createIndex("dirty", "dirty");
      d.createObjectStore("meta");
    },
  });
  return dbPromise;
}

export async function allRecords(): Promise<StoredRecord[]> {
  return (await db()).getAll("records");
}

export async function putRecords(records: StoredRecord[]): Promise<void> {
  if (records.length === 0) return;
  const tx = (await db()).transaction("records", "readwrite");
  for (const r of records) void tx.store.put(r);
  await tx.done;
}

export async function dirtyCount(): Promise<number> {
  return (await db()).countFromIndex("records", "dirty", 1);
}

export async function getMeta<T>(key: string): Promise<T | undefined> {
  return (await db()).get("meta", key);
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  await (await db()).put("meta", value, key);
}

export async function wipeDevice(): Promise<void> {
  const d = await db();
  const tx = d.transaction(["records", "meta"], "readwrite");
  void tx.objectStore("records").clear();
  void tx.objectStore("meta").clear();
  await tx.done;
}

export const localPort: LocalPort = {
  async get(id) {
    return (await db()).get("records", id);
  },
  putMany: putRecords,
  async dirty() {
    return (await db()).getAllFromIndex("records", "dirty", 1);
  },
  async markClean(id, updatedAt) {
    const tx = (await db()).transaction("records", "readwrite");
    const rec = (await tx.store.get(id)) as StoredRecord | undefined;
    if (rec && rec.updatedAt === updatedAt) await tx.store.put({ ...rec, dirty: 0 });
    await tx.done;
  },
  async cursor() {
    return (await getMeta<number>("cursor")) ?? 0;
  },
  setCursor: (seq) => setMeta("cursor", seq),
};
