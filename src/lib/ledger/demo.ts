// A made-up sample group so people can try every screen before entering real records.
import { newId } from "./crypto";
import { addMonthsISO, todayISO } from "./rules";
import type { Loan, Meeting, Member, Outcome, Role, Signature, Tx, TxType } from "./types";

export const DEMO_PIN = "1234";

type SealFn = (tx: Omit<Tx, "seal" | "signatures" | "voided">) => Promise<string>;

const PEOPLE: [string, Role][] = [
  ["Lakshmi Devi", "president"],
  ["Meena Kumari", "secretary"],
  ["Saraswathi R", "treasurer"],
  ["Kavitha M", "member"],
  ["Anjali P", "member"],
  ["Revathi S", "member"],
  ["Fatima B", "member"],
  ["Sunita Y", "member"],
];

/** A wavy line that stands in for a hand-drawn signature. */
function squiggle(seed: number): string {
  let d = "M 30 70";
  for (let i = 1; i <= 8; i++) {
    const x = 30 + i * 30;
    const y = 60 + (((seed * (i + 3) * 37) % 50) - 25);
    d += ` Q ${x - 15} ${y + (i % 2 ? -28 : 28)} ${x} ${y}`;
  }
  return d;
}

export async function buildDemo(seal: SealFn) {
  const today = todayISO();
  const month = (ago: number) => addMonthsISO(today, -ago);
  const members: Member[] = PEOPLE.map(([name, role], i) => ({
    id: newId(),
    name,
    role,
    phone: "",
    joinedOn: month(8),
    color: i,
    active: true,
  }));
  const id = (i: number) => members[i]?.id ?? "";
  const [president, secretary, treasurer] = [id(0), id(1), id(2)];

  const transactions: Tx[] = [];
  let clock = Date.now() - 200 * 86_400_000;
  const add = async (
    type: TxType,
    amount: number,
    date: string,
    memberId: string | null,
    note: string,
    opts: { loanId?: string; page?: string; witnesses?: number[] } = {},
  ) => {
    clock += 60_000;
    const base = {
      id: newId(),
      type,
      amount,
      memberId,
      loanId: opts.loanId ?? null,
      date,
      note,
      paperRef: opts.page ?? "",
      recordedBy: treasurer,
      createdAt: clock,
    };
    const s = await seal(base);
    const signatures: Signature[] = (opts.witnesses ?? [0, 1]).map((w) => ({
      memberId: id(w),
      path: squiggle(w + 2),
      signedAt: clock + 120_000,
      seal: s,
    }));
    transactions.push({ ...base, seal: s, signatures, voided: null });
  };

  const loans: Loan[] = [
    {
      id: newId(),
      memberId: id(3),
      principal: 10000,
      monthlyInterestPct: 2,
      termMonths: 10,
      purpose: "Buy two goats",
      category: "livestock",
      disbursedOn: month(5),
      createdAt: clock,
    },
    {
      id: newId(),
      memberId: id(6),
      principal: 4000,
      monthlyInterestPct: 2,
      termMonths: 4,
      purpose: "Stock for vegetable stall",
      category: "shop",
      disbursedOn: month(4),
      createdAt: clock,
    },
    {
      id: newId(),
      memberId: id(4),
      principal: 6000,
      monthlyInterestPct: 2,
      termMonths: 6,
      purpose: "Sewing machine",
      category: "tailoring",
      disbursedOn: month(3),
      createdAt: clock,
    },
  ];
  const [goats, stall, sewing] = loans.map((l) => l.id);

  const meetings: Meeting[] = [];
  const absent: Record<number, number[]> = { 4: [7], 2: [5, 7], 0: [6] };
  await add("income", 25000, month(5), null, "Revolving fund from the village federation", {
    page: "1",
  });

  for (let ago = 5; ago >= 0; ago--) {
    const date = month(ago);
    const page = String(6 - ago);
    const present = members.filter((_, i) => !(absent[ago] ?? []).includes(i));
    const last = ago === 0;
    for (const m of present)
      await add("saving", 100, date, m.id, "Monthly saving", {
        page,
        witnesses: last ? (m.id === id(3) ? [0] : []) : [0, 1],
      });

    if (ago === 5)
      await add("loan_out", 10000, date, id(3), "Buy two goats", { loanId: goats!, page });
    if (ago === 4) {
      await add("loan_out", 4000, date, id(6), "Stock for vegetable stall", {
        loanId: stall!,
        page,
      });
      await add("expense", 150, date, null, "New register book and pens", { page });
    }
    if (ago === 3)
      await add("loan_out", 6000, date, id(4), "Sewing machine", { loanId: sewing!, page });
    if (ago <= 4)
      await add("repayment", 1200, date, id(3), "Instalment", {
        loanId: goats!,
        page,
        witnesses: last ? [1] : [0, 1],
      });
    if (ago <= 3)
      await add("repayment", 1080, date, id(6), "Instalment", {
        loanId: stall!,
        page,
        witnesses: last ? [] : [0, 1],
      });
    if (ago === 2) {
      await add("repayment", 1120, date, id(4), "Instalment", { loanId: sewing!, page });
      await add("fine", 20, date, id(5), "Absent without telling", { page });
    }
    if (ago === 1)
      await add("income", 480, date, null, "Bank interest on savings account", { page });

    meetings.push({
      id: newId(),
      date,
      place: "Community hall",
      agenda: "Savings, loan repayments, new loan requests",
      minutes:
        ago === 5
          ? "Savings collected from all members. Kavitha asked for a loan to buy goats. The group agreed."
          : ago === 3
            ? "Anjali asked for a loan for a sewing machine. Treasurer read out the balance from the register."
            : last
              ? "Savings collected. Anjali has missed two instalments; she promised to pay next meeting."
              : "Savings and instalments collected. Balance read aloud and matched with the paper register.",
      present: present.map((m) => m.id),
      decisions:
        ago === 5
          ? [
              {
                id: newId(),
                text: "Give Kavitha a loan of ₹10,000 for 10 months",
                agreed: 8,
                against: 0,
              },
            ]
          : ago === 4
            ? [
                {
                  id: newId(),
                  text: "Give Fatima a loan of ₹4,000 for 4 months",
                  agreed: 7,
                  against: 0,
                },
              ]
            : ago === 3
              ? [
                  {
                    id: newId(),
                    text: "Give Anjali a loan of ₹6,000 for 6 months",
                    agreed: 7,
                    against: 1,
                  },
                ]
              : ago === 2
                ? [
                    {
                      id: newId(),
                      text: "Fine of ₹20 for missing a meeting without notice",
                      agreed: 6,
                      against: 0,
                    },
                  ]
                : last
                  ? [
                      {
                        id: newId(),
                        text: "Visit the bank next month to ask about a group loan",
                        agreed: 7,
                        against: 0,
                      },
                    ]
                  : [],
      paperRef: page,
      recordedBy: secretary,
      createdAt: clock,
    });
  }

  const outcomes: Outcome[] = [
    {
      id: newId(),
      loanId: goats!,
      date: month(1),
      usedFor: "Bought two goats; one has had kids",
      incomeBefore: 3000,
      incomeAfter: 5200,
      note: "Sells milk to neighbours every morning.",
      recordedBy: president,
    },
    {
      id: newId(),
      loanId: stall!,
      date: month(1),
      usedFor: "Bought vegetables in bulk from the mandi",
      incomeBefore: 2500,
      incomeAfter: 4100,
      note: "Stall now open six days a week.",
      recordedBy: president,
    },
  ];

  return { members, transactions, loans, meetings, outcomes };
}
