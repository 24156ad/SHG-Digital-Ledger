// Voice typing (speech to text) and read-aloud (text to speech), for members who prefer not to type or read.
import { Mic, Square, Volume2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useLedger } from "@/lib/ledger/store";
import { cn } from "@/lib/utils";

export const VOICE_LANGS: [string, string][] = [
  ["en-IN", "English"],
  ["hi-IN", "हिन्दी (Hindi)"],
  ["ta-IN", "தமிழ் (Tamil)"],
  ["te-IN", "తెలుగు (Telugu)"],
  ["kn-IN", "ಕನ್ನಡ (Kannada)"],
  ["ml-IN", "മലയാളം (Malayalam)"],
  ["mr-IN", "मराठी (Marathi)"],
  ["bn-IN", "বাংলা (Bengali)"],
  ["gu-IN", "ગુજરાતી (Gujarati)"],
  ["pa-IN", "ਪੰਜਾਬੀ (Punjabi)"],
  ["or-IN", "ଓଡ଼ିଆ (Odia)"],
];

interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}

function recognitionCtor(): (new () => Recognition) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as Record<string, unknown>;
  return (w["SpeechRecognition"] ?? w["webkitSpeechRecognition"] ?? null) as
    (new () => Recognition) | null;
}

export function useVoiceLang() {
  return useLedger().data.settings?.voiceLang ?? "en-IN";
}

function useDictation(onText: (text: string) => void) {
  const lang = useVoiceLang();
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const rec = useRef<Recognition | null>(null);
  const cb = useRef(onText);
  cb.current = onText;

  useEffect(() => {
    setSupported(recognitionCtor() !== null);
    return () => rec.current?.stop();
  }, []);

  const toggle = () => {
    if (listening) {
      rec.current?.stop();
      return;
    }
    const Ctor = recognitionCtor();
    if (!Ctor) return;
    const r = new Ctor();
    r.lang = lang;
    r.interimResults = false;
    r.continuous = false;
    r.onresult = (e) => {
      const text = Array.from(e.results)
        .map((res) => res[0]?.transcript ?? "")
        .join(" ")
        .trim();
      if (text) cb.current(text);
    };
    r.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed")
        toast.error("Allow the microphone to use voice typing.");
      else if (e.error === "network")
        toast.error("Voice typing needs internet. Please type instead.");
      else if (e.error === "no-speech") toast("Did not hear anything. Tap the mic and speak.");
    };
    r.onend = () => setListening(false);
    rec.current = r;
    try {
      r.start();
      setListening(true);
    } catch {
      setListening(false);
    }
  };

  return { supported, listening, toggle };
}

function MicButton({
  listening,
  onClick,
  label,
}: {
  listening: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={listening ? "Stop listening" : label}
      aria-pressed={listening}
      className={cn(
        "flex size-12 shrink-0 items-center justify-center rounded-full transition-colors focus-visible:outline-hidden focus-visible:ring-3 focus-visible:ring-ring",
        listening
          ? "mic-live bg-destructive text-destructive-foreground"
          : "bg-marigold text-marigold-foreground hover:bg-marigold/85",
      )}
    >
      {listening ? <Square className="size-5" /> : <Mic className="size-6" />}
    </button>
  );
}

/** Pulls the number out of something spoken: "one thousand two hundred rupees" arrives as "1,200 rupees". */
export function spokenNumber(text: string): string {
  const digits = text.replace(/[,\s]/g, "").match(/\d+/);
  return digits ? digits[0] : "";
}

type VoiceInputProps = {
  value: string;
  onChange: (value: string) => void;
  numeric?: boolean;
  name: string;
} & Omit<React.ComponentProps<typeof Input>, "value" | "onChange" | "name">;

export function VoiceInput({
  value,
  onChange,
  numeric = false,
  name,
  className,
  ...rest
}: VoiceInputProps) {
  const voice = useDictation((text) => {
    if (numeric) {
      const n = spokenNumber(text);
      if (n) onChange(n);
      else toast("Please say the amount as a number.");
    } else onChange(value ? `${value} ${text}` : text);
  });
  return (
    <span className="flex items-center gap-2">
      <Input
        {...rest}
        name={name}
        value={value}
        inputMode={numeric ? "numeric" : rest.inputMode}
        onChange={(e) => onChange(numeric ? e.target.value.replace(/\D/g, "") : e.target.value)}
        className={cn("h-12 min-w-0 flex-1 bg-card text-lg md:text-lg", className)}
      />
      {voice.supported ? (
        <MicButton listening={voice.listening} onClick={voice.toggle} label={`Speak ${name}`} />
      ) : null}
    </span>
  );
}

export function VoiceTextarea({
  value,
  onChange,
  name,
  rows = 4,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  name: string;
  rows?: number;
  placeholder?: string;
}) {
  const voice = useDictation((text) => onChange(value ? `${value} ${text}` : text));
  return (
    <span className="flex items-start gap-2">
      <Textarea
        name={name}
        value={value}
        rows={rows}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="min-w-0 flex-1 bg-card text-lg md:text-lg"
      />
      {voice.supported ? (
        <MicButton listening={voice.listening} onClick={voice.toggle} label={`Speak ${name}`} />
      ) : null}
    </span>
  );
}

/** Reads text aloud in the group's chosen voice language, where the phone can. */
export function SpeakButton({
  text,
  label = "Listen",
  className,
}: {
  text: string;
  label?: string;
  className?: string;
}) {
  const lang = useVoiceLang();
  const [supported, setSupported] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  useEffect(() => {
    setSupported("speechSynthesis" in window);
    return () => window.speechSynthesis?.cancel();
  }, []);
  if (!supported) return null;
  return (
    <button
      type="button"
      onClick={() => {
        window.speechSynthesis.cancel();
        if (speaking) {
          setSpeaking(false);
          return;
        }
        const u = new SpeechSynthesisUtterance(text);
        u.lang = lang.startsWith("en") ? "en-IN" : lang;
        u.rate = 0.9;
        u.onend = () => setSpeaking(false);
        u.onerror = () => setSpeaking(false);
        setSpeaking(true);
        window.speechSynthesis.speak(u);
      }}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-semibold transition-colors focus-visible:outline-hidden focus-visible:ring-3 focus-visible:ring-ring",
        className ?? "bg-marigold-soft text-marigold-foreground hover:bg-marigold/60",
      )}
    >
      {speaking ? <Square className="size-4" /> : <Volume2 className="size-5" />}
      {speaking ? "Stop" : label}
    </button>
  );
}
