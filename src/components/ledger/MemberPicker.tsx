import { Check } from "lucide-react";
import type { Member } from "@/lib/ledger/types";
import { cn } from "@/lib/utils";
import { Avatar } from "./ui";

/** Pick members by face-chip instead of a typed list. `multiple` turns it into an attendance grid. */
export function MemberPicker({
  members,
  selected,
  onToggle,
  label,
  note,
}: {
  members: Pick<Member, "id" | "name" | "color">[];
  selected: string[];
  onToggle: (id: string) => void;
  label: string;
  note?: (id: string) => string | undefined;
}) {
  return (
    <div role="group" aria-label={label} className="grid grid-cols-3 gap-2 sm:grid-cols-4">
      {members.map((m) => {
        const on = selected.includes(m.id);
        return (
          <button
            key={m.id}
            type="button"
            aria-pressed={on}
            onClick={() => onToggle(m.id)}
            className={cn(
              "relative flex flex-col items-center gap-1 rounded-2xl border-2 p-2 text-center transition-colors focus-visible:outline-hidden focus-visible:ring-3 focus-visible:ring-ring",
              on ? "border-primary bg-primary-soft" : "border-border bg-card hover:bg-accent",
            )}
          >
            {on ? (
              <span className="absolute right-1.5 top-1.5 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                <Check className="size-3.5" />
              </span>
            ) : null}
            <Avatar person={m} />
            <span className="w-full truncate text-sm font-semibold leading-tight">{m.name}</span>
            {note?.(m.id) ? (
              <span className="text-xs text-muted-foreground">{note(m.id)}</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
