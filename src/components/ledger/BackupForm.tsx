import { Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { lovable } from "@/integrations/lovable";
import { ledger } from "@/lib/ledger/store";
import { errorText, Field } from "./ui";

/** Sign in to the group's backup account. `restore` hides "create account". */
export function BackupForm({ restore = false }: { restore?: boolean }) {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setNotice("");
    try {
      await fn();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const google = () =>
    run(async () => {
      const result = await lovable.auth.signInWithOAuth("google", {
        redirect_uri: window.location.origin,
      });
      if (result.error) throw new Error("Google sign-in did not finish. Please try again.");
      if (!result.redirected) await ledger.syncNow();
    });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      if (mode === "in") await ledger.signIn(email, password);
      else if (await ledger.signUp(email, password))
        setNotice("Almost done. Open the email we sent you and tap the link, then sign in here.");
    });
  };

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={google}
        disabled={busy}
        className="flex h-12 w-full items-center justify-center rounded-xl border border-[#747775] bg-[#FFFFFF] pl-3 pr-3 text-sm font-medium leading-5 text-[#1F1F1F] disabled:opacity-60"
      >
        <svg
          aria-hidden="true"
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          width="18"
          height="18"
          className="mr-2.5"
        >
          <path
            fill="#4285F4"
            d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
          />
          <path
            fill="#FBBC05"
            d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
          />
          <path
            fill="#EA4335"
            d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
          />
        </svg>
        Continue with Google
      </button>

      <div className="flex items-center gap-3 text-sm text-muted-foreground">
        <span className="h-px flex-1 bg-border" /> or with email{" "}
        <span className="h-px flex-1 bg-border" />
      </div>

      <form onSubmit={submit} className="space-y-3">
        <Field label="Email">
          <Input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-12 bg-card text-lg md:text-lg"
          />
        </Field>
        <Field
          label="Password"
          {...(mode === "up" ? { hint: "At least 8 letters or numbers." } : {})}
        >
          <Input
            type="password"
            required
            minLength={mode === "up" ? 8 : 1}
            autoComplete={mode === "in" ? "current-password" : "new-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="h-12 bg-card text-lg md:text-lg"
          />
        </Field>
        <Button type="submit" disabled={busy} className="h-12 w-full text-base">
          {busy ? <Loader2 className="animate-spin" /> : null}
          {mode === "in" ? "Sign in to backup" : "Create backup account"}
        </Button>
      </form>

      {notice ? (
        <p role="status" className="rounded-xl bg-primary-soft p-3 font-semibold text-primary">
          {notice}
        </p>
      ) : null}

      <div className="flex flex-wrap justify-between gap-2 text-sm font-semibold text-primary">
        {restore ? (
          <span />
        ) : (
          <button
            type="button"
            className="underline-offset-4 hover:underline"
            onClick={() => setMode(mode === "in" ? "up" : "in")}
          >
            {mode === "in"
              ? "New here? Create a backup account"
              : "Already have an account? Sign in"}
          </button>
        )}
        <button
          type="button"
          className="underline-offset-4 hover:underline"
          onClick={() =>
            email
              ? run(async () => {
                  await ledger.sendReset(email);
                  setNotice("We sent a link to set a new password. Check your email.");
                })
              : toast("Type your email first, then tap this again.")
          }
        >
          Forgot password?
        </button>
      </div>
    </div>
  );
}
