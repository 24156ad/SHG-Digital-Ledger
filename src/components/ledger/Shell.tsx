import { Link, useLocation } from "@tanstack/react-router";
import {
  CalendarDays,
  Cloud,
  CloudAlert,
  Grid2x2,
  HandCoins,
  Home,
  Lock,
  RefreshCw,
  Smartphone,
  Wallet,
  WifiOff,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { ROLE_LABEL } from "@/lib/ledger/rules";
import { currentMember, ledger, useLedger, type SyncInfo } from "@/lib/ledger/store";
import { cn } from "@/lib/utils";
import { Avatar, BrandMark, Chip } from "./ui";

const NAV = [
  { to: "/", label: "Home", icon: Home },
  { to: "/money", label: "Money", icon: Wallet },
  { to: "/loans", label: "Loans", icon: HandCoins },
  { to: "/meetings", label: "Meetings", icon: CalendarDays },
  { to: "/more", label: "More", icon: Grid2x2 },
] as const;
const MORE_PAGES = ["/more", "/members", "/learn", "/report", "/settings"];

export function useOnline() {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return online;
}

export function syncLabel(sync: SyncInfo, online: boolean) {
  if (!sync.email)
    return { text: "Saved on this phone", tone: "neutral" as const, icon: Smartphone };
  if (!online || sync.state === "offline")
    return {
      text: sync.pending ? `No internet · ${sync.pending} waiting` : "No internet",
      tone: "warn" as const,
      icon: WifiOff,
    };
  if (sync.state === "syncing")
    return { text: "Backing up…", tone: "neutral" as const, icon: RefreshCw };
  if (sync.state === "error")
    return { text: "Backup problem", tone: "bad" as const, icon: CloudAlert };
  if (sync.pending)
    return { text: `${sync.pending} waiting to back up`, tone: "warn" as const, icon: Cloud };
  return { text: "Backed up", tone: "good" as const, icon: Cloud };
}

export function Shell({ children }: { children: ReactNode }) {
  const state = useLedger();
  const me = currentMember(state);
  const online = useOnline();
  const path = useLocation({ select: (l) => l.pathname });
  const status = syncLabel(state.sync, online);
  const isActive = (to: string) =>
    to === "/" ? path === "/" : to === "/more" ? MORE_PAGES.includes(path) : path.startsWith(to);

  return (
    <div className="min-h-dvh md:pl-24">
      <header className="no-print sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur-sm">
        <div className="mx-auto grid max-w-4xl grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <BrandMark className="md:hidden" />
            <div className="min-w-0">
              <p className="truncate font-display text-lg font-bold leading-tight">
                {state.data.settings?.name ?? "Sakhi Khata"}
              </p>
              <Link
                to="/settings"
                className="inline-flex rounded-full focus-visible:outline-hidden focus-visible:ring-3 focus-visible:ring-ring"
              >
                <Chip tone={status.tone}>
                  <status.icon
                    className={cn(
                      state.sync.state === "syncing" &&
                        online &&
                        state.sync.email &&
                        "animate-spin",
                    )}
                  />
                  {status.text}
                </Chip>
              </Link>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <div className="hidden text-right sm:block">
              <p className="font-semibold leading-tight">{me?.name}</p>
              <p className="text-sm leading-tight text-muted-foreground">
                {me ? ROLE_LABEL[me.role] : ""}
              </p>
            </div>
            <Avatar person={me} />
            <button
              type="button"
              onClick={() => ledger.lock()}
              aria-label="Lock the ledger"
              className="flex size-11 items-center justify-center rounded-full border-2 border-border bg-card text-primary transition-colors hover:bg-accent focus-visible:outline-hidden focus-visible:ring-3 focus-visible:ring-ring"
            >
              <Lock className="size-5" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 pb-28 pt-5 md:pb-10">{children}</main>

      <nav
        aria-label="Main"
        className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] md:inset-y-0 md:left-0 md:right-auto md:w-24 md:border-r md:border-t-0 md:pb-0"
      >
        <BrandMark className="mx-auto mb-4 mt-4 hidden size-12 md:block" />
        <ul className="grid grid-cols-5 md:grid-cols-1 md:gap-1 md:px-2">
          {NAV.map((item) => {
            const active = isActive(item.to);
            return (
              <li key={item.to}>
                <Link
                  to={item.to}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex flex-col items-center gap-0.5 px-1 py-2 text-sm font-semibold transition-colors focus-visible:outline-hidden focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring md:rounded-2xl md:py-3",
                    active ? "text-primary" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <span
                    className={cn(
                      "flex h-9 w-14 items-center justify-center rounded-full transition-colors",
                      active && "bg-primary-soft",
                    )}
                  >
                    <item.icon className="size-6" />
                  </span>
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
