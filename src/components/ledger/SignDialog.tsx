import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatMoney, TX_LABEL, witnessBlock } from "@/lib/ledger/rules";
import { ledger, useLedger } from "@/lib/ledger/store";
import type { Tx } from "@/lib/ledger/types";
import { MemberPicker } from "./MemberPicker";
import { PinPad } from "./PinPad";
import { SignaturePad } from "./SignaturePad";
import { errorText } from "./ui";

/** A witness picks their name, draws their signature and confirms with their own PIN. */
export function SignDialog({ tx, onClose }: { tx: Tx; onClose: () => void }) {
  const { data } = useLedger();
  const [who, setWho] = useState<string | null>(null);
  const [path, setPath] = useState("");
  const eligible = data.members.filter((m) => m.active && !witnessBlock(tx, m.id));
  const person = data.members.find((m) => m.id === who);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Sign as witness</DialogTitle>
          <DialogDescription className="text-base">
            {TX_LABEL[tx.type]} of {formatMoney(tx.amount)}. Sign only if you saw this money change
            hands.
          </DialogDescription>
        </DialogHeader>
        {!person ? (
          eligible.length ? (
            <div>
              <p className="mb-2 font-semibold">Who is signing?</p>
              <MemberPicker
                members={eligible}
                selected={[]}
                onToggle={setWho}
                label="Who is signing"
              />
            </div>
          ) : (
            <p className="text-muted-foreground">
              Everyone who can witness this entry has already signed.
            </p>
          )
        ) : (
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => setWho(null)}
              className="inline-flex items-center gap-1.5 font-semibold text-primary"
            >
              <ArrowLeft className="size-5" /> {person.name} — not you?
            </button>
            <SignaturePad value={path} onChange={setPath} />
            {path ? (
              <PinPad
                label={`${person.name}, enter your PIN to sign`}
                onSubmit={async (pin) => {
                  try {
                    await ledger.signTx(tx.id, person.id, pin, path);
                    toast.success(`${person.name} signed.`);
                    onClose();
                    return true;
                  } catch (e) {
                    if (errorText(e) !== "Wrong PIN.") toast.error(errorText(e));
                    return false;
                  }
                }}
              />
            ) : (
              <p className="text-center text-muted-foreground">
                Draw your signature above, then enter your PIN.
              </p>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
