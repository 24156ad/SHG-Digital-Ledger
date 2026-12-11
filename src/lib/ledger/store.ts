// The app's single source of truth: decrypted ledger in memory, encrypted copy on the device,
// and a background sync to the cloud backup when the device is online.
import { useSyncExternalStore } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  decryptJson,
  encryptJson,
  importDataKey,
  newId,
  randomBytes,
  sha256Hex,
  unwrapKey,
  wrapKey,
} from "./crypto";
import { allRecords, dirtyCount, getMeta, localPort, putRecords, setMeta, wipeDevice } from "./db";
import { buildDemo, DEMO_PIN } from "./demo";
import { eraseRemote, remoteGroupId, remotePort } from "./remote";
import {
  can,
  groupBalance,
  loanSummary,
  ROLE_LABEL,
  sealInput,
  todayISO,
  txDirection,
  witnessBlock,
  type Action,
} from "./rules";
import { syncOnce, type StoredRecord } from "./sync";
import {
  emptyData,
  type Collection,
  type GroupSettings,
  type KeyEntry,
  type LedgerData,
  type Loan,
  type Meeting,
  type Member,
  type Outcome,
  type Role,
  type Tx,
} from "./types";

export type Status = "loading" | "setup" | "locked" | "unlocked";

export interface SyncInfo {
  email: string | null;
  state: "off" | "idle" | "syncing" | "offline" | "error";
  pending: number;
  lastSyncAt: number | null;
  error: string | null;
}

export interface LedgerState {
  status: Status;
  keyring: (KeyEntry & { groupName: string })[];
  demo: boolean;
  meId: string | null;
  data: LedgerData;
  sync: SyncInfo;
}

type Entry = KeyEntry & { groupName: string };

let state: LedgerState = {
  status: "loading",
  keyring: [],
  demo: false,
  meId: null,
  data: emptyData(),
  sync: { email: null, state: "off", pending: 0, lastSyncAt: null, error: null },
};
const listeners = new Set<() => void>();
let rawKey: Uint8Array | null = null;
let dataKey: CryptoKey | null = null;
const stamps = new Map<string, number>();

function set(patch: Partial<LedgerState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}
function setSync(patch: Partial<SyncInfo>) {
  set({ sync: { ...state.sync, ...patch } });
}

export function useLedger(): LedgerState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => state,
  );
}

export function currentMember(s: LedgerState): Member | undefined {
  return s.data.members.find((m) => m.id === s.meId);
}

const LIST_KEYS = ["members", "transactions", "loans", "outcomes", "meetings"] as const;

async function loadFromDb() {
  const records = await allRecords();
  const keyring: Entry[] = [];
  const data = emptyData();
  stamps.clear();
  for (const r of records) {
    stamps.set(r.id, r.updatedAt);
    if (r.deleted) continue;
    if (r.collection === "keyring") {
      try {
        keyring.push(JSON.parse(r.payload) as Entry);
      } catch {
        /* skip unreadable entry */
      }
      continue;
    }
    if (!dataKey) continue;
    const value = await decryptJson<unknown>(dataKey, r.payload);
    if (!value) continue;
    if (r.collection === "settings") data.settings = value as GroupSettings;
    else if ((LIST_KEYS as readonly string[]).includes(r.collection))
      (data[r.collection as (typeof LIST_KEYS)[number]] as unknown[]).push(value);
  }
  keyring.sort((a, b) => a.name.localeCompare(b.name));
  data.members.sort((a, b) => a.name.localeCompare(b.name));
  const status: Status =
    keyring.length === 0 ? "setup" : dataKey && state.meId ? "unlocked" : "locked";
  set({ keyring, data, status, sync: { ...state.sync, pending: await dirtyCount() } });
}

async function write(collection: string, id: string, value: unknown, deleted = false) {
  const recordId = `${collection}:${id}`;
  let payload: string;
  if (collection === "keyring") payload = JSON.stringify(value);
  else {
    if (!dataKey) throw new Error("The ledger is locked.");
    payload = await encryptJson(dataKey, value);
  }
  const updatedAt = Math.max(Date.now(), (stamps.get(recordId) ?? 0) + 1);
  stamps.set(recordId, updatedAt);
  const record: StoredRecord = { id: recordId, collection, payload, updatedAt, deleted, dirty: 1 };
  await putRecords([record]);
}

async function save<K extends Exclude<Collection, "settings">>(
  collection: K,
  item: LedgerData[K][number],
) {
  await write(collection, item.id, item);
  const list = state.data[collection] as { id: string }[];
  const next = list.some((x) => x.id === item.id)
    ? list.map((x) => (x.id === item.id ? item : x))
    : [...list, item];
  set({
    data: { ...state.data, [collection]: next },
    sync: { ...state.sync, pending: await dirtyCount() },
  });
  scheduleSync();
}

function me(): Member {
  const m = currentMember(state);
  if (!m) throw new Error("Please unlock the ledger first.");
  return m;
}

function need(action: Action) {
  const m = me();
  if (!can(m.role, action))
    throw new Error(`A ${ROLE_LABEL[m.role].toLowerCase()} is not allowed to do this.`);
  return m;
}

function groupId(): string {
  const id = state.keyring[0]?.groupId;
  if (!id) throw new Error("No group on this device yet.");
  return id;
}

async function writeKeyEntry(
  member: Pick<Member, "id" | "name" | "color">,
  pin: string,
  gid: string,
  groupName: string,
) {
  if (!rawKey) throw new Error("The ledger is locked.");
  const wrapped = await wrapKey(rawKey, pin);
  const entry: Entry = {
    groupId: gid,
    groupName,
    memberId: member.id,
    name: member.name,
    color: member.color,
    ...wrapped,
  };
  await write("keyring", member.id, entry);
  return entry;
}

function validPin(pin: string) {
  if (!/^\d{4}$/.test(pin)) throw new Error("A PIN is 4 numbers.");
}

async function sealOf(tx: Omit<Tx, "seal" | "signatures" | "voided">) {
  return sha256Hex(sealInput(tx));
}

async function startGroup(
  name: string,
  village: string,
): Promise<{ gid: string; settings: GroupSettings }> {
  rawKey = randomBytes(32);
  dataKey = await importDataKey(rawKey);
  const settings: GroupSettings = {
    id: "group",
    name: name.trim(),
    village: village.trim(),
    savingPerMeeting: 100,
    monthlyInterestPct: 2,
    witnessesRequired: 2,
    voiceLang: "en-IN",
    createdOn: todayISO(),
  };
  await write("settings", "group", settings);
  return { gid: newId(), settings };
}

export interface NewTx {
  type: Tx["type"];
  amount: number;
  memberId: string | null;
  loanId: string | null;
  date: string;
  note: string;
  paperRef: string;
}

async function buildTx(input: NewTx, recordedBy: string): Promise<Tx> {
  const base = { ...input, id: newId(), recordedBy, createdAt: Date.now() };
  return { ...base, seal: await sealOf(base), signatures: [], voided: null };
}

function checkTx(input: NewTx) {
  if (!Number.isFinite(input.amount) || input.amount <= 0)
    throw new Error("Enter an amount above zero.");
  if (!input.date) throw new Error("Choose a date.");
  if (txDirection(input.type) === -1) {
    const box = groupBalance(state.data.transactions);
    if (input.amount > box)
      throw new Error(`The group box only has ₹${box.toLocaleString("en-IN")}.`);
  }
  if ((input.type === "saving" || input.type === "fine") && !input.memberId)
    throw new Error("Choose the member.");
  if (input.type === "repayment") {
    const loan = state.data.loans.find((l) => l.id === input.loanId);
    if (!loan) throw new Error("Choose the loan being repaid.");
    const left = loanSummary(loan, state.data.transactions, todayISO()).outstanding;
    if (input.amount > left)
      throw new Error(`Only ₹${left.toLocaleString("en-IN")} is left to repay on this loan.`);
  }
}

export const ledger = {
  async createGroup(input: { groupName: string; village: string; name: string; pin: string }) {
    if (!input.groupName.trim() || !input.name.trim())
      throw new Error("Fill in the group and your name.");
    validPin(input.pin);
    const { gid, settings } = await startGroup(input.groupName, input.village);
    const member: Member = {
      id: newId(),
      name: input.name.trim(),
      role: "president",
      phone: "",
      joinedOn: todayISO(),
      color: 0,
      active: true,
    };
    await write("members", member.id, member);
    await writeKeyEntry(member, input.pin, gid, settings.name);
    await setMeta("demo", false);
    set({ meId: member.id, demo: false });
    await loadFromDb();
    scheduleSync();
  },

  async loadDemo() {
    const { gid, settings } = await startGroup("Mahalakshmi Mahila Sangam", "Keelapatti");
    const demo = await buildDemo(sealOf);
    for (const m of demo.members) {
      await write("members", m.id, m);
      await writeKeyEntry(m, DEMO_PIN, gid, settings.name);
    }
    for (const key of ["transactions", "loans", "outcomes", "meetings"] as const)
      for (const item of demo[key]) await write(key, item.id, item);
    await setMeta("demo", true);
    rawKey = null;
    dataKey = null;
    set({ demo: true, meId: null });
    await loadFromDb();
  },

  async unlock(memberId: string, pin: string): Promise<boolean> {
    const entry = state.keyring.find((k) => k.memberId === memberId);
    if (!entry) return false;
    const raw = await unwrapKey(entry, pin);
    if (!raw) return false;
    rawKey = raw;
    dataKey = await importDataKey(raw);
    set({ meId: memberId });
    await loadFromDb();
    return true;
  },

  lock() {
    rawKey = null;
    dataKey = null;
    set({ meId: null, data: emptyData(), status: state.keyring.length ? "locked" : "setup" });
  },

  async checkPin(memberId: string, pin: string): Promise<boolean> {
    const entry = state.keyring.find((k) => k.memberId === memberId);
    return !!entry && (await unwrapKey(entry, pin)) !== null;
  },

  async addMember(input: { name: string; role: Role; phone: string; pin: string }) {
    need("manageMembers");
    if (!input.name.trim()) throw new Error("Enter the member's name.");
    validPin(input.pin);
    const member: Member = {
      id: newId(),
      name: input.name.trim(),
      role: input.role,
      phone: input.phone.trim(),
      joinedOn: todayISO(),
      color: state.data.members.length % 8,
      active: true,
    };
    const entry = await writeKeyEntry(
      member,
      input.pin,
      groupId(),
      state.data.settings?.name ?? "",
    );
    set({ keyring: [...state.keyring, entry].sort((a, b) => a.name.localeCompare(b.name)) });
    await save("members", member);
  },

  async updateMember(member: Member) {
    need("manageMembers");
    const others = state.data.members.filter((m) => m.id !== member.id);
    const leaderLeft = [...others, member].some((m) => m.role === "president" && m.active);
    if (!leaderLeft) throw new Error("The group must keep one active president.");
    const entry = state.keyring.find((k) => k.memberId === member.id);
    if (entry && entry.name !== member.name) {
      const next = { ...entry, name: member.name.trim() };
      await write("keyring", member.id, next);
      set({ keyring: state.keyring.map((k) => (k.memberId === member.id ? next : k)) });
    }
    await save("members", { ...member, name: member.name.trim() });
  },

  /** A member sets their own PIN; the president can reset a forgotten one. */
  async setPin(memberId: string, pin: string) {
    const m = me();
    if (m.id !== memberId && !can(m.role, "manageMembers"))
      throw new Error("Only the president can reset another member's PIN.");
    validPin(pin);
    const target = state.data.members.find((x) => x.id === memberId);
    if (!target) throw new Error("Member not found.");
    const entry = await writeKeyEntry(target, pin, groupId(), state.data.settings?.name ?? "");
    set({
      keyring: state.keyring.map((k) => (k.memberId === memberId ? entry : k)),
      sync: { ...state.sync, pending: await dirtyCount() },
    });
    scheduleSync();
  },

  async updateSettings(patch: Partial<Omit<GroupSettings, "id" | "createdOn">>) {
    const onlyVoice = Object.keys(patch).every((k) => k === "voiceLang");
    if (!onlyVoice) need("manageSettings");
    const current = state.data.settings;
    if (!current) throw new Error("No group yet.");
    const next: GroupSettings = { ...current, ...patch };
    if (!next.name.trim()) throw new Error("The group needs a name.");
    next.witnessesRequired = Math.min(3, Math.max(1, Math.round(next.witnessesRequired)));
    await write("settings", "group", next);
    if (next.name !== current.name) {
      const keyring = state.keyring.map((k) => ({ ...k, groupName: next.name }));
      for (const k of keyring) await write("keyring", k.memberId, k);
      set({ keyring });
    }
    set({
      data: { ...state.data, settings: next },
      sync: { ...state.sync, pending: await dirtyCount() },
    });
    scheduleSync();
  },

  async addTx(input: NewTx): Promise<Tx> {
    const m = need("recordMoney");
    if (input.type === "loan_out") throw new Error("Give a loan from the Loans page.");
    checkTx(input);
    const tx = await buildTx(input, m.id);
    await save("transactions", tx);
    return tx;
  },

  async addLoan(input: Omit<Loan, "id" | "createdAt"> & { paperRef: string }): Promise<Loan> {
    const m = need("recordMoney");
    if (!input.memberId) throw new Error("Choose who takes the loan.");
    if (!(input.termMonths >= 1)) throw new Error("Enter the number of months.");
    if (!input.purpose.trim()) throw new Error("Say what the loan is for.");
    const { paperRef, ...rest } = input;
    const loan: Loan = { ...rest, id: newId(), createdAt: Date.now() };
    const txInput: NewTx = {
      type: "loan_out",
      amount: loan.principal,
      memberId: loan.memberId,
      loanId: loan.id,
      date: loan.disbursedOn,
      note: loan.purpose,
      paperRef,
    };
    checkTx(txInput);
    await save("loans", loan);
    await save("transactions", await buildTx(txInput, m.id));
    return loan;
  },

  async signTx(txId: string, memberId: string, pin: string, path: string) {
    const tx = state.data.transactions.find((t) => t.id === txId);
    if (!tx) throw new Error("Entry not found.");
    const block = witnessBlock(tx, memberId);
    if (block) throw new Error(block);
    if (!path) throw new Error("Draw your signature first.");
    if (!(await ledger.checkPin(memberId, pin))) throw new Error("Wrong PIN.");
    await save("transactions", {
      ...tx,
      signatures: [...tx.signatures, { memberId, path, signedAt: Date.now(), seal: tx.seal }],
    });
  },

  async voidTx(txId: string, reason: string) {
    const m = need("voidEntry");
    const tx = state.data.transactions.find((t) => t.id === txId);
    if (!tx || tx.voided) return;
    if (!reason.trim()) throw new Error("Say why the entry is cancelled.");
    await save("transactions", {
      ...tx,
      voided: { by: m.id, at: Date.now(), reason: reason.trim() },
    });
  },

  async saveMeeting(input: Omit<Meeting, "id" | "recordedBy" | "createdAt"> & { id?: string }) {
    const m = need("recordMeeting");
    if (!input.date) throw new Error("Choose the meeting date.");
    const existing = state.data.meetings.find((x) => x.id === input.id);
    const meeting: Meeting = {
      ...input,
      id: existing?.id ?? newId(),
      recordedBy: existing?.recordedBy ?? m.id,
      createdAt: existing?.createdAt ?? Date.now(),
    };
    await save("meetings", meeting);
    return meeting;
  },

  async addOutcome(input: Omit<Outcome, "id" | "recordedBy">) {
    const m = me();
    const loan = state.data.loans.find((l) => l.id === input.loanId);
    if (!loan) throw new Error("Loan not found.");
    if (!can(m.role, "recordOutcome") && loan.memberId !== m.id)
      throw new Error("Only the borrower or an office bearer can add this.");
    if (!input.usedFor.trim()) throw new Error("Say how the money was used.");
    await save("outcomes", { ...input, id: newId(), recordedBy: m.id });
  },

  // ---- cloud backup ----
  async signIn(email: string, password: string) {
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw new Error(error.message);
    await runSync();
  },

  /** Returns true when the account still has to be confirmed from the email link. */
  async signUp(email: string, password: string): Promise<boolean> {
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { emailRedirectTo: window.location.origin },
    });
    if (error) throw new Error(error.message);
    if (data.session) await runSync();
    return !data.session;
  },

  async sendReset(email: string) {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) throw new Error(error.message);
  },

  async signOutBackup() {
    await supabase.auth.signOut();
    await setMeta("backupUser", null);
    setSync({ email: null, state: "off", error: null });
  },

  syncNow: () => runSync(),

  async eraseEverything(alsoCloud: boolean) {
    need("manageSettings");
    if (alsoCloud && state.sync.email) await eraseRemote();
    await supabase.auth.signOut();
    await wipeDevice();
    rawKey = null;
    dataKey = null;
    stamps.clear();
    set({
      status: "setup",
      keyring: [],
      demo: false,
      meId: null,
      data: emptyData(),
      sync: { email: null, state: "off", pending: 0, lastSyncAt: null, error: null },
    });
  },

  /** Leave the sample group and start again (no sign-in needed). */
  async clearDemo() {
    if (!state.demo) return;
    await wipeDevice();
    rawKey = null;
    dataKey = null;
    stamps.clear();
    set({ status: "setup", keyring: [], demo: false, meId: null, data: emptyData() });
  },
};

// ---- background sync ----
let syncing = false;
let again = false;
let timer: ReturnType<typeof setTimeout> | undefined;

function scheduleSync() {
  clearTimeout(timer);
  timer = setTimeout(() => void runSync(), 1500);
}

async function runSync(): Promise<void> {
  if (syncing) {
    again = true;
    return;
  }
  syncing = true;
  try {
    const { data } = await supabase.auth.getSession();
    const user = data.session?.user;
    if (!user) {
      setSync({ email: null, state: "off" });
      return;
    }
    if (state.demo) {
      await supabase.auth.signOut();
      setSync({
        email: null,
        state: "off",
        error: "The sample group is not backed up. Start your own group first.",
      });
      return;
    }
    setSync({ email: user.email ?? "your account" });
    if (!navigator.onLine) {
      setSync({ state: "offline" });
      return;
    }
    setSync({ state: "syncing", error: null });
    if ((await getMeta<string | null>("backupUser")) !== user.id) {
      const remote = await remoteGroupId();
      const local = state.keyring[0]?.groupId ?? null;
      if (remote && local && remote !== local) {
        await supabase.auth.signOut();
        setSync({
          email: null,
          state: "off",
          error: "This account already holds another group's ledger. Use a different account.",
        });
        return;
      }
      if (!remote && !local) {
        await supabase.auth.signOut();
        setSync({ email: null, state: "off", error: "No backup was found in this account." });
        return;
      }
      // New account for this device: send everything and read everything.
      const all = await allRecords();
      await putRecords(all.map((r) => ({ ...r, dirty: 1 as const })));
      await setMeta("cursor", 0);
      await setMeta("backupUser", user.id);
    }
    const result = await syncOnce(localPort, remotePort(user.id));
    if (result.pulled > 0) await loadFromDb();
    const now = Date.now();
    await setMeta("lastSyncAt", now);
    setSync({ state: "idle", lastSyncAt: now, pending: await dirtyCount() });
  } catch (e) {
    console.error("Backup sync failed", e);
    setSync({
      state: navigator.onLine ? "error" : "offline",
      error: navigator.onLine ? "Backup could not finish. It will try again." : null,
    });
  } finally {
    syncing = false;
    if (again) {
      again = false;
      scheduleSync();
    }
  }
}

let started = false;
let hiddenAt = 0;
const AUTO_LOCK_MS = 5 * 60 * 1000;

/** Call once in the browser. Opens the on-device ledger and starts the backup loop. */
export async function initLedger() {
  if (started || typeof window === "undefined") return;
  started = true;
  try {
    const [demo, lastSyncAt] = await Promise.all([
      getMeta<boolean>("demo"),
      getMeta<number>("lastSyncAt"),
    ]);
    set({ demo: !!demo, sync: { ...state.sync, lastSyncAt: lastSyncAt ?? null } });
    await loadFromDb();
  } catch (e) {
    console.error("Could not open the on-device ledger", e);
    set({ status: "setup" });
  }
  supabase.auth.onAuthStateChange((event) => {
    if (event === "SIGNED_IN" || event === "SIGNED_OUT") setTimeout(() => void runSync(), 0);
  });
  window.addEventListener("online", () => void runSync());
  window.addEventListener("offline", () => {
    if (state.sync.email) setSync({ state: "offline" });
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) hiddenAt = Date.now();
    else {
      if (hiddenAt && Date.now() - hiddenAt > AUTO_LOCK_MS && state.status === "unlocked")
        ledger.lock();
      void runSync();
    }
  });
  setInterval(() => {
    if (!document.hidden) void runSync();
  }, 60_000);
  void runSync();
}
