import { Ban, CircleCheck, Clock } from "lucide-react";
import { witnessState } from "@/lib/ledger/rules";
import type { Tx } from "@/lib/ledger/types";
import { Chip } from "./ui";

export function StatusChip({ tx, required }: { tx: Tx; required: number }) {
  const w = witnessState(tx, required);
  if (w.status === "voided")
    return (
      <Chip tone="bad">
        <Ban /> Cancelled
      </Chip>
    );
  if (w.status === "verified")
    return (
      <Chip tone="good">
        <CircleCheck /> Verified
      </Chip>
    );
  return (
    <Chip tone="warn">
      <Clock /> {w.have} of {w.need} signed
    </Chip>
  );
}
