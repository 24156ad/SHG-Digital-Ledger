import { Delete, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

/** Four-number PIN keypad. `onSubmit` answers false when the PIN is wrong. */
export function PinPad({
  onSubmit,
  label = "Enter your 4-number PIN",
}: {
  onSubmit: (pin: string) => Promise<boolean>;
  label?: string;
}) {
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState(false);

  const press = (d: string) => {
    if (busy || pin.length >= 4) return;
    setWrong(false);
    const next = pin + d;
    setPin(next);
    if (next.length === 4) {
      setBusy(true);
      void onSubmit(next)
        .then((ok) => {
          if (!ok) setWrong(true);
          setPin("");
        })
        .catch(() => {
          setWrong(true);
          setPin("");
        })
        .finally(() => setBusy(false));
    }
  };
  const back = () => !busy && setPin((p) => p.slice(0, -1));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") back();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="mx-auto w-full max-w-xs">
      <p className="text-center font-semibold">{label}</p>
      <div className={cn("my-4 flex justify-center gap-3", wrong && "shake")} aria-live="polite">
        {[0, 1, 2, 3].map((i) => (
          <span
            key={i}
            className={cn(
              "size-4 rounded-full border-2 border-primary transition-colors",
              i < pin.length ? "bg-primary" : "bg-transparent",
            )}
          />
        ))}
        <span className="sr-only">{pin.length} of 4 numbers entered</span>
      </div>
      <p
        className={cn("mb-3 h-6 text-center font-semibold text-destructive", !wrong && "invisible")}
        role="alert"
      >
        {wrong ? "Wrong PIN. Try again." : "-"}
      </p>
      <div className="grid grid-cols-3 gap-3">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
          <Key key={d} onClick={() => press(d)} disabled={busy}>
            {d}
          </Key>
        ))}
        <span className="flex items-center justify-center text-primary">
          {busy ? <Loader2 className="size-6 animate-spin" aria-label="Checking" /> : null}
        </span>
        <Key onClick={() => press("0")} disabled={busy}>
          0
        </Key>
        <Key onClick={back} disabled={busy} label="Delete last number">
          <Delete className="size-6" />
        </Key>
      </div>
    </div>
  );
}

function Key({
  children,
  onClick,
  disabled,
  label,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled: boolean;
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="flex h-16 items-center justify-center rounded-2xl border-2 border-border bg-card font-display text-2xl font-bold text-foreground transition-colors hover:bg-accent focus-visible:outline-hidden focus-visible:ring-3 focus-visible:ring-ring active:bg-primary-soft disabled:opacity-60"
    >
      {children}
    </button>
  );
}
