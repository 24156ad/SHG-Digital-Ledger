export type Role = "president" | "secretary" | "treasurer" | "member";

export interface Member {
  id: string;
  name: string;
  role: Role;
  phone: string;
  joinedOn: string;
  color: number;
  active: boolean;
}

export interface GroupSettings {
  id: "group";
  name: string;
  village: string;
  savingPerMeeting: number;
  monthlyInterestPct: number;
  witnessesRequired: number;
  voiceLang: string;
  createdOn: string;
}

export type TxType = "saving" | "repayment" | "fine" | "income" | "loan_out" | "expense";

export interface Signature {
  memberId: string;
  /** SVG path of the hand-drawn mark, in a 300x120 box. */
  path: string;
  signedAt: number;
  /** Seal of the entry at the moment of signing. */
  seal: string;
}

export interface Tx {
  id: string;
  type: TxType;
  amount: number;
  memberId: string | null;
  loanId: string | null;
  date: string;
  note: string;
  /** Page number in the paper register, when the entry was also written there. */
  paperRef: string;
  recordedBy: string;
  createdAt: number;
  seal: string;
  signatures: Signature[];
  voided: { by: string; at: number; reason: string } | null;
}

export interface Loan {
  id: string;
  memberId: string;
  principal: number;
  monthlyInterestPct: number;
  termMonths: number;
  purpose: string;
  category: LoanCategory;
  disbursedOn: string;
  createdAt: number;
}

export type LoanCategory =
  "livestock" | "farming" | "shop" | "tailoring" | "education" | "health" | "house" | "other";

export interface Outcome {
  id: string;
  loanId: string;
  date: string;
  usedFor: string;
  incomeBefore: number;
  incomeAfter: number;
  note: string;
  recordedBy: string;
}

export interface Decision {
  id: string;
  text: string;
  agreed: number;
  against: number;
}

export interface Meeting {
  id: string;
  date: string;
  place: string;
  agenda: string;
  minutes: string;
  present: string[];
  decisions: Decision[];
  paperRef: string;
  recordedBy: string;
  createdAt: number;
}

export interface LedgerData {
  settings: GroupSettings | null;
  members: Member[];
  transactions: Tx[];
  loans: Loan[];
  outcomes: Outcome[];
  meetings: Meeting[];
}

export const emptyData = (): LedgerData => ({
  settings: null,
  members: [],
  transactions: [],
  loans: [],
  outcomes: [],
  meetings: [],
});

export type Collection =
  "settings" | "members" | "transactions" | "loans" | "outcomes" | "meetings";

/** One login entry per member: the group's data key, locked with that member's PIN. */
export interface KeyEntry {
  groupId: string;
  memberId: string;
  name: string;
  color: number;
  salt: string;
  iv: string;
  wrapped: string;
}
