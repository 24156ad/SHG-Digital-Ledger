import {
  ArrowLeft,
  CloudDownload,
  FlaskConical,
  Loader2,
  Lock,
  ShieldCheck,
  Users,
  WifiOff,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DEMO_PIN } from "@/lib/ledger/demo";
import { ledger, useLedger } from "@/lib/ledger/store";
import { BackupForm } from "./BackupForm";
import { PinPad } from "./PinPad";
import { Avatar, BrandMark, Card, errorText, Field } from "./ui";

function Frame({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-lg flex-col justify-center px-4 py-8">
      <div className="mb-6 flex items-center gap-3">
        <BrandMark className="size-14" />
        <div>
          <p className="font-display text-3xl font-bold leading-none text-primary">Sakhi Khata</p>
          <p className="text-muted-foreground">Our group's ledger, on our phone</p>
        </div>
      </div>
      {children}
    </main>
  );
}

export function Splash() {
  return (
    <Frame>
      <div className="flex items-center gap-3 text-muted-foreground" role="status">
        <Loader2 className="size-5 animate-spin" /> Opening the ledger…
      </div>
    </Frame>
  );
}

export function Setup() {
  const { sync } = useLedger();
  const [view, setView] = useState<"home" | "new" | "restore">("home");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ groupName: "", village: "", name: "", pin: "", pin2: "" });
  const field = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm({
      ...form,
      [k]: k.startsWith("pin") ? e.target.value.replace(/\D/g, "").slice(0, 4) : e.target.value,
    });

  const act = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  if (view === "new")
    return (
      <Frame>
        <BackButton onClick={() => setView("home")} />
        <h1 className="mb-1 text-2xl font-bold">Start our group</h1>
        <p className="mb-5 text-muted-foreground">
          The person who sets up the group becomes its president and can add everyone else.
        </p>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (form.pin !== form.pin2) return void toast.error("The two PINs are not the same.");
            void act(() => ledger.createGroup(form));
          }}
        >
          <Field label="Group name">
            <Input
              required
              value={form.groupName}
              onChange={field("groupName")}
              className="h-12 bg-card text-lg md:text-lg"
            />
          </Field>
          <Field label="Village or town">
            <Input
              value={form.village}
              onChange={field("village")}
              className="h-12 bg-card text-lg md:text-lg"
            />
          </Field>
          <Field label="Your name">
            <Input
              required
              value={form.name}
              onChange={field("name")}
              className="h-12 bg-card text-lg md:text-lg"
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Choose a PIN" hint="4 numbers only you know">
              <Input
                required
                type="password"
                inputMode="numeric"
                pattern="\d{4}"
                value={form.pin}
                onChange={field("pin")}
                className="h-12 bg-card text-center text-2xl tracking-[0.4em] md:text-2xl"
              />
            </Field>
            <Field label="PIN again">
              <Input
                required
                type="password"
                inputMode="numeric"
                pattern="\d{4}"
                value={form.pin2}
                onChange={field("pin2")}
                className="h-12 bg-card text-center text-2xl tracking-[0.4em] md:text-2xl"
              />
            </Field>
          </div>
          <Button type="submit" disabled={busy} className="h-14 w-full text-lg">
            {busy ? <Loader2 className="animate-spin" /> : <Users />} Create the group
          </Button>
        </form>
      </Frame>
    );

  if (view === "restore")
    return (
      <Frame>
        <BackButton onClick={() => setView("home")} />
        <h1 className="mb-1 text-2xl font-bold">Bring back our ledger</h1>
        <p className="mb-5 text-muted-foreground">
          Sign in to the backup account your group used before. Every member then opens the ledger
          with the same PIN as before.
        </p>
        {sync.error ? (
          <p
            role="alert"
            className="mb-4 rounded-xl bg-money-out-soft p-3 font-semibold text-money-out"
          >
            {sync.error}
          </p>
        ) : null}
        {sync.state === "syncing" ? (
          <p role="status" className="mb-4 flex items-center gap-2 font-semibold text-primary">
            <Loader2 className="size-5 animate-spin" /> Fetching your ledger…
          </p>
        ) : null}
        <BackupForm restore />
      </Frame>
    );

  return (
    <Frame>
      <h1 className="mb-2 text-3xl font-bold">Welcome</h1>
      <p className="mb-6 text-lg text-muted-foreground">
        Keep savings, loans and meetings in one place. It works without internet, and every entry is
        checked by members.
      </p>
      <div className="space-y-3">
        <Button
          onClick={() => setView("new")}
          className="h-16 w-full justify-start gap-3 px-5 text-lg [&_svg]:size-6"
        >
          <Users /> Start our group
        </Button>
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => act(() => ledger.loadDemo())}
          className="h-16 w-full justify-start gap-3 border-2 px-5 text-lg [&_svg]:size-6"
        >
          {busy ? <Loader2 className="animate-spin" /> : <FlaskConical />} Try the sample group
        </Button>
        <Button
          variant="outline"
          onClick={() => setView("restore")}
          className="h-16 w-full justify-start gap-3 border-2 px-5 text-lg [&_svg]:size-6"
        >
          <CloudDownload /> Bring back from backup
        </Button>
      </div>
      <ul className="mt-8 grid gap-3 text-muted-foreground sm:grid-cols-3">
        <li className="flex items-center gap-2">
          <WifiOff className="size-5 shrink-0 text-primary" /> Works with no internet
        </li>
        <li className="flex items-center gap-2">
          <Lock className="size-5 shrink-0 text-primary" /> Locked with PINs
        </li>
        <li className="flex items-center gap-2">
          <ShieldCheck className="size-5 shrink-0 text-primary" /> Signed by witnesses
        </li>
      </ul>
    </Frame>
  );
}

function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="mb-4 inline-flex items-center gap-1.5 rounded-lg py-1 pr-2 font-semibold text-primary hover:bg-accent"
    >
      <ArrowLeft className="size-5" /> Back
    </button>
  );
}

export function LockScreen() {
  const { keyring, demo } = useLedger();
  const [who, setWho] = useState<string | null>(null);
  const person = keyring.find((k) => k.memberId === who);

  return (
    <Frame>
      <Card className="p-5">
        <p className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Group</p>
        <h1 className="mb-4 text-2xl font-bold">{keyring[0]?.groupName ?? "Our group"}</h1>
        {person ? (
          <div>
            <BackButton onClick={() => setWho(null)} />
            <div className="mb-4 flex flex-col items-center gap-2">
              <Avatar person={person} size="xl" />
              <p className="font-display text-xl font-semibold">{person.name}</p>
            </div>
            <PinPad onSubmit={(pin) => ledger.unlock(person.memberId, pin)} />
          </div>
        ) : (
          <div>
            <p className="mb-3 text-lg font-semibold">Who is using the phone? Tap your name.</p>
            <div className="grid grid-cols-3 gap-2">
              {keyring.map((k) => (
                <button
                  key={k.memberId}
                  type="button"
                  onClick={() => setWho(k.memberId)}
                  className="flex flex-col items-center gap-1.5 rounded-2xl border-2 border-border bg-card p-3 transition-colors hover:border-primary/60 hover:bg-accent focus-visible:outline-hidden focus-visible:ring-3 focus-visible:ring-ring"
                >
                  <Avatar person={k} size="lg" />
                  <span className="w-full truncate text-center font-semibold leading-tight">
                    {k.name}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </Card>
      {demo ? (
        <div className="mt-4 rounded-2xl bg-marigold-soft p-4 text-marigold-foreground">
          <p className="font-semibold">
            This is a sample group with made-up people. Every PIN is {DEMO_PIN}.
          </p>
          <p className="mt-1 text-sm">
            Lakshmi is the president, Meena the secretary, Saraswathi the treasurer.
          </p>
          <button
            type="button"
            onClick={() => void ledger.clearDemo()}
            className="mt-2 font-semibold underline underline-offset-4"
          >
            Remove the sample and start our own group
          </button>
        </div>
      ) : null}
    </Frame>
  );
}
