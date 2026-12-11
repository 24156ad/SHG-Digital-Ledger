import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { Member } from "@/lib/ledger/types";

export function BrandMark({ className }: { className?: string }) {
  return (
    <img
      src="/favicon.svg"
      alt=""
      width={40}
      height={40}
      className={cn("size-10 rounded-xl", className)}
    />
  );
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export function Avatar({
  person,
  size = "md",
  className,
}: {
  person: Pick<Member, "name" | "color"> | undefined;
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
}) {
  const sizes = {
    sm: "size-8 text-xs",
    md: "size-11 text-sm",
    lg: "size-16 text-xl",
    xl: "size-20 text-2xl",
  };
  return (
    <span
      aria-hidden="true"
      data-hue={person?.color ?? 0}
      className={cn(
        "member-avatar inline-flex shrink-0 items-center justify-center rounded-full font-display font-bold",
        sizes[size],
        className,
      )}
    >
      {person ? initials(person.name) : "?"}
    </span>
  );
}

export function PageHeader({
  title,
  hint,
  action,
}: {
  title: string;
  hint?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-5 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3">
      <div className="min-w-0">
        <h1 className="text-3xl font-bold text-foreground">{title}</h1>
        {hint ? <p className="mt-1 text-muted-foreground">{hint}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn("rounded-2xl border border-border bg-card p-4 shadow-card", className)}>
      {children}
    </div>
  );
}

export function Empty({ icon, title, hint }: { icon: ReactNode; title: string; hint: string }) {
  return (
    <div className="rounded-2xl border-2 border-dashed border-border px-6 py-10 text-center">
      <div className="mx-auto mb-3 flex size-14 items-center justify-center rounded-full bg-secondary text-primary [&_svg]:size-7">
        {icon}
      </div>
      <p className="font-display text-xl font-semibold">{title}</p>
      <p className="mx-auto mt-1 max-w-sm text-muted-foreground">{hint}</p>
    </div>
  );
}

export function Chip({
  tone = "neutral",
  children,
  className,
}: {
  tone?: "neutral" | "good" | "warn" | "bad";
  children: ReactNode;
  className?: string;
}) {
  const tones = {
    neutral: "bg-secondary text-secondary-foreground",
    good: "bg-primary-soft text-primary",
    warn: "bg-marigold-soft text-marigold-foreground",
    bad: "bg-money-out-soft text-money-out",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-sm font-semibold [&_svg]:size-3.5",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block font-semibold text-foreground">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-sm text-muted-foreground">{hint}</span> : null}
    </label>
  );
}

/** Large tap target with an icon on top: the main way to move around the app. */
export function tileClass(active = false) {
  return cn(
    "flex min-h-24 flex-col items-center justify-center gap-2 rounded-2xl border-2 p-3 text-center font-semibold leading-tight transition-colors focus-visible:outline-hidden focus-visible:ring-3 focus-visible:ring-ring [&_svg]:size-8",
    active
      ? "border-primary bg-primary-soft text-primary"
      : "border-border bg-card text-foreground hover:border-primary/60 hover:bg-accent",
  );
}

export function errorText(e: unknown) {
  return e instanceof Error ? e.message : "Something went wrong. Please try again.";
}
