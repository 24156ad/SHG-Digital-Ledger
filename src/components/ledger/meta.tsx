import {
  Banknote,
  BookOpen,
  Briefcase,
  Gavel,
  GraduationCap,
  HandCoins,
  HeartPulse,
  Home,
  PiggyBank,
  Scissors,
  ShoppingBag,
  Sprout,
  Store,
  Tractor,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { LoanCategory, TxType } from "@/lib/ledger/types";

export const TX_ICON: Record<TxType, LucideIcon> = {
  saving: PiggyBank,
  repayment: HandCoins,
  fine: Gavel,
  income: Sprout,
  loan_out: Banknote,
  expense: ShoppingBag,
};

export const CATEGORY: Record<LoanCategory, { label: string; icon: LucideIcon }> = {
  livestock: { label: "Animals", icon: Sprout },
  farming: { label: "Farming", icon: Tractor },
  shop: { label: "Shop", icon: Store },
  tailoring: { label: "Tailoring", icon: Scissors },
  education: { label: "School", icon: GraduationCap },
  health: { label: "Health", icon: HeartPulse },
  house: { label: "House", icon: Home },
  other: { label: "Other", icon: Briefcase },
};

export const PaperIcon = BookOpen;

export function FormDialog({
  title,
  description,
  onClose,
  children,
}: {
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">{title}</DialogTitle>
          <DialogDescription className={description ? "text-base" : "sr-only"}>
            {description ?? title}
          </DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}

/** Reads one optional text value out of the page address. */
export function searchText(search: Record<string, unknown>, key: string): string | undefined {
  const v = search[key];
  return typeof v === "string" && v ? v : undefined;
}
