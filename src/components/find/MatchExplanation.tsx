import { CircleCheck, CircleX, Info, TriangleAlert } from "lucide-react";
import { FACTOR_LABELS, VERDICT_LABELS, type CheckStatus, type MatchResult, type Verdict } from "@/lib/matching/match";
import { cn } from "@/utils/cn";

const STATUS: Record<CheckStatus, { Icon: typeof Info; className: string; label: string }> = {
  pass: { Icon: CircleCheck, className: "text-success-600", label: "Fits" },
  partial: { Icon: TriangleAlert, className: "text-warning-600", label: "Check with publisher" },
  fail: { Icon: CircleX, className: "text-error-600", label: "Doesn't fit" },
  info: { Icon: Info, className: "text-gray-500", label: "Note" },
};

const VERDICT_STYLE: Record<Verdict, string> = {
  compatible: "bg-success-50 text-success-600",
  potential: "bg-warning-50 text-warning-600",
  not_compatible: "bg-error-50 text-error-600",
};

/** Coloured pill with the match verdict. Colour is always paired with text. */
export function VerdictBadge({ verdict }: { verdict: Verdict }) {
  return (
    <span className={cn("rounded-full px-2.5 py-1 text-xs font-semibold", VERDICT_STYLE[verdict])}>
      {VERDICT_LABELS[verdict]}
    </span>
  );
}

/** The factor-by-factor list explaining a match result. */
export function MatchChecks({ match }: { match: MatchResult }) {
  return (
    <ul className="grid gap-2">
      {match.checks.map((c) => {
        const s = STATUS[c.status];
        return (
          <li key={c.factor} className="flex gap-2.5 text-sm">
            <s.Icon aria-hidden="true" className={cn("mt-0.5 size-4 shrink-0", s.className)} strokeWidth={2} />
            <span>
              <span className="font-semibold">{FACTOR_LABELS[c.factor]}</span>
              <span className="sr-only"> ({s.label})</span>: <span className="text-gray-700">{c.message}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Collapsible "Why this result?" panel shown under a journey card. */
export function MatchExplanation({ match }: { match: MatchResult }) {
  return (
    <details className="group/why mt-2 rounded-md border border-gray-200 bg-white px-4 py-2.5 text-sm">
      <summary className="flex min-h-9 cursor-pointer items-center gap-2 font-semibold text-blue-600">
        Why {match.verdict === "compatible" ? "it's a match" : "it might work"}
      </summary>
      <div className="pt-2 pb-1">
        <MatchChecks match={match} />
      </div>
    </details>
  );
}
