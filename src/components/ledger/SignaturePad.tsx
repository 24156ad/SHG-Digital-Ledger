import { Eraser } from "lucide-react";
import { useRef, useState } from "react";
import { cn } from "@/lib/utils";

const W = 300;
const H = 120;

/** Finger or mouse signature. Reports an SVG path, or "" when cleared. */
export function SignaturePad({
  value,
  onChange,
}: {
  value: string;
  onChange: (path: string) => void;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const [drawing, setDrawing] = useState(false);

  const point = (e: React.PointerEvent) => {
    const box = ref.current?.getBoundingClientRect();
    if (!box) return "0 0";
    const x = Math.round(((e.clientX - box.left) / box.width) * W);
    const y = Math.round(((e.clientY - box.top) / box.height) * H);
    return `${Math.min(W, Math.max(0, x))} ${Math.min(H, Math.max(0, y))}`;
  };

  return (
    <div>
      <div className="relative">
        <svg
          ref={ref}
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label="Signature box. Draw your signature or mark here."
          className="w-full touch-none rounded-2xl border-2 border-dashed border-input bg-card"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            setDrawing(true);
            onChange(`${value} M ${point(e)}`.trim());
          }}
          onPointerMove={(e) => drawing && onChange(`${value} L ${point(e)}`)}
          onPointerUp={() => setDrawing(false)}
          onPointerCancel={() => setDrawing(false)}
        >
          <line x1="20" y1="95" x2="280" y2="95" className="stroke-border" strokeWidth="1.5" />
          <path
            d={value}
            fill="none"
            className="stroke-foreground"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        {!value ? (
          <p className="pointer-events-none absolute inset-0 flex items-center justify-center text-muted-foreground">
            Sign here with your finger
          </p>
        ) : null}
      </div>
      <button
        type="button"
        onClick={() => onChange("")}
        disabled={!value}
        className="mt-2 inline-flex items-center gap-1.5 rounded-lg px-2 py-1 font-semibold text-primary hover:bg-accent disabled:opacity-40"
      >
        <Eraser className="size-4" /> Clear and sign again
      </button>
    </div>
  );
}

export function SignatureView({ path, className }: { path: string; className?: string }) {
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      aria-hidden="true"
      className={cn("h-12 w-28 rounded-lg bg-secondary/60", className)}
    >
      <path
        d={path}
        fill="none"
        className="stroke-foreground"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
