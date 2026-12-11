// The group's rules: who may do what, how money adds up, when an entry counts as verified.
import type { LedgerData, Loan, Role, Tx, TxType } from "./types";

export const ROLE_LABEL: Record<Role, string> = {
  president: "President",
  secretary: "Secretary",
  treasurer: "Treasurer",
  member: "Member",
};

export type Action =
  | "manageMembers"
  | "manageSettings"
  | "manageBackup"
  | "recordMoney"
  | "recordMeeting"
  | "recordOutcome"
  | "voidEntry";

const ALLOWED: Record<Role, Action[]> = {
  president: [
    "manageMembers",
    "manageSettings",
    "manageBackup",
    "recordMoney",
    "recordMeeting",
    "recordOutcome",
    "voidEntry",
  ],
  treasurer: ["recordMoney", "recordOutcome"],
  secretary: ["recordMeeting", "recordOutcome"],
  member: [],
};

export function can(role: Role | undefined, action: Action): boolean {
  return role ? ALLOWED[role].includes(action) : false;
}

export const TX_LABEL: Record<TxType, string> = {
  saving: "Saving",
  repayment: "Loan repayment",
  fine: "Fine",
  income: "Other income",
  loan_out: "Loan given",
  expense: "Expense",
};

/** +1 when money comes into the group box, -1 when it leaves. */
export function txDirection(type: TxType): 1 | -1 {
  return type === "loan_out" || type === "expense" ? -1 : 1;
}

/** The exact fields a signature vouches for. Changing any of them breaks the seal. */
export function sealInput(tx: Omit<Tx, "seal" | "signatures" | "voided">): string {
  return JSON.stringify([
    tx.id,
    tx.type,
    tx.amount,
    tx.memberId,
    tx.loanId,
    tx.date,
    tx.note,
    tx.paperRef,
    tx.recordedBy,
    tx.createdAt,
  ]);
}

export type WitnessStatus = "voided" | "verified" | "pending";

export function witnessState(tx: Tx, required: number) {
  const valid = tx.signatures.filter((s) => s.seal === tx.seal);
  const status: WitnessStatus = tx.voided
    ? "voided"
    : valid.length >= required
      ? "verified"
      : "pending";
  return { status, have: valid.length, need: required };
}

/** A witness must be someone other than the person who wrote the entry, and signs once. */
export function witnessBlock(tx: Tx, memberId: string): string | null {
  if (tx.voided) return "This entry was cancelled.";
  if (tx.recordedBy === memberId) return "The person who wrote the entry cannot witness it.";
  if (tx.signatures.some((s) => s.memberId === memberId)) return "Already signed.";
  return null;
}

const live = (txs: Tx[]) => txs.filter((t) => !t.voided);

export function groupBalance(txs: Tx[]): number {
  return live(txs).reduce((sum, t) => sum + txDirection(t.type) * t.amount, 0);
}

export function memberSavings(txs: Tx[], memberId: string): number {
  return live(txs)
    .filter((t) => t.type === "saving" && t.memberId === memberId)
    .reduce((s, t) => s + t.amount, 0);
}

export function totalOf(txs: Tx[], type: TxType): number {
  return live(txs)
    .filter((t) => t.type === type)
    .reduce((s, t) => s + t.amount, 0);
}

export function todayISO(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function addMonthsISO(iso: string, months: number): string {
  const [y = 1970, m = 1, d = 1] = iso.split("-").map(Number);
  const target = new Date(y, m - 1 + months, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(d, lastDay));
  return todayISO(target);
}

/** Whole months that have fully passed between two dates. */
export function monthsBetween(fromISO: string, toISO: string): number {
  const [fy = 0, fm = 0, fd = 0] = fromISO.split("-").map(Number);
  const [ty = 0, tm = 0, td = 0] = toISO.split("-").map(Number);
  const months = (ty - fy) * 12 + (tm - fm) - (td < fd ? 1 : 0);
  return Math.max(0, months);
}

export type LoanStatus = "active" | "overdue" | "closed";

/**
 * Flat interest: interest = amount x monthly rate x number of months, shared equally
 * across the monthly instalments.
 */
export function loanSummary(loan: Loan, txs: Tx[], today: string) {
  const interest = Math.round((loan.principal * loan.monthlyInterestPct * loan.termMonths) / 100);
  const totalDue = loan.principal + interest;
  const instalment = Math.ceil(totalDue / loan.termMonths);
  const repaid = live(txs)
    .filter((t) => t.type === "repayment" && t.loanId === loan.id)
    .reduce((s, t) => s + t.amount, 0);
  const outstanding = Math.max(0, totalDue - repaid);
  const monthsElapsed = Math.min(loan.termMonths, monthsBetween(loan.disbursedOn, today));
  const expectedByNow = Math.min(totalDue, instalment * monthsElapsed);
  const overdue = Math.max(0, expectedByNow - repaid);
  const status: LoanStatus = outstanding === 0 ? "closed" : overdue > 0 ? "overdue" : "active";
  return {
    interest,
    totalDue,
    instalment,
    repaid,
    outstanding,
    monthsElapsed,
    expectedByNow,
    overdue,
    status,
    dueDate: addMonthsISO(loan.disbursedOn, loan.termMonths),
    nextDue:
      status === "closed"
        ? null
        : addMonthsISO(loan.disbursedOn, Math.min(loan.termMonths, monthsElapsed + 1)),
  };
}

export interface CreditPart {
  key: "repayment" | "attendance" | "savings" | "verified";
  label: string;
  weight: number;
  /** 0..1, or null when the group has no records for it yet. */
  value: number | null;
}

/** A 0-100 readiness score a bank officer can read at a glance. */
export function creditProfile(data: LedgerData, today: string) {
  const active = data.members.filter((m) => m.active);
  const required = data.settings?.witnessesRequired ?? 2;

  let expected = 0;
  let paidOnTime = 0;
  for (const loan of data.loans) {
    const s = loanSummary(loan, data.transactions, today);
    expected += s.expectedByNow;
    paidOnTime += Math.min(s.repaid, s.expectedByNow);
  }
  const repayment = expected > 0 ? paidOnTime / expected : null;

  const recent = [...data.meetings].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
  const attendance =
    recent.length && active.length
      ? recent.reduce((s, m) => s + Math.min(1, m.present.length / active.length), 0) /
        recent.length
      : null;

  const savingEntries = live(data.transactions).filter((t) => t.type === "saving").length;
  const savings =
    data.meetings.length && active.length
      ? Math.min(1, savingEntries / (data.meetings.length * active.length))
      : null;

  const entries = live(data.transactions);
  const verified = entries.length
    ? entries.filter((t) => witnessState(t, required).status === "verified").length / entries.length
    : null;

  const parts: CreditPart[] = [
    { key: "repayment", label: "Loans repaid on time", weight: 40, value: repayment },
    { key: "attendance", label: "Meeting attendance", weight: 25, value: attendance },
    { key: "savings", label: "Regular saving", weight: 20, value: savings },
    { key: "verified", label: "Entries witnessed", weight: 15, value: verified },
  ];
  const known = parts.filter((p) => p.value !== null);
  const weight = known.reduce((s, p) => s + p.weight, 0);
  const score = weight
    ? Math.round((known.reduce((s, p) => s + p.weight * (p.value ?? 0), 0) / weight) * 100)
    : null;
  const grade =
    score === null ? null : score >= 80 ? "A" : score >= 60 ? "B" : score >= 40 ? "C" : "D";
  return { score, grade, parts };
}

export function formatMoney(n: number): string {
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}

export function formatDate(iso: string): string {
  const [y = 1970, m = 1, d = 1] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
