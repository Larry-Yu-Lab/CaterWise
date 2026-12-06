import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Maximize2,
  MessageSquarePlus,
  RefreshCw,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { CaterWiseLogo } from "@/components/brand/CaterWiseLogo";
import type { AiAgentReply, EventConstraints } from "@/context/PlanningContext";
import { formatCurrency } from "@/data/mock-plan";
import { buildOrderBreakdown } from "@/lib/engine/planner";
import { cn } from "@/lib/utils";

type AiSummaryPanelProps = {
  reply: AiAgentReply;
  constraints: EventConstraints;
  loading: boolean;
  onSubmitFeedback: (feedback: string) => Promise<void>;
  onContinueToCompare?: () => void;
  compact?: boolean;
};

const QUICK_FEEDBACK_CHIPS = [
  {
    label: "Cheaper option",
    prompt: "Find a cheaper vendor option",
    tone: "bg-amber-50 border-amber-200 text-amber-900 hover:bg-amber-100",
  },
  {
    label: "Faster delivery",
    prompt: "Prioritize faster delivery ETA",
    tone: "bg-sky-50 border-sky-200 text-sky-900 hover:bg-sky-100",
  },
  {
    label: "Add extra buffer",
    prompt: "Add extra food buffer (+20%)",
    tone: "bg-emerald-50 border-emerald-200 text-emerald-900 hover:bg-emerald-100",
  },
  {
    label: "Swap top vendor",
    prompt: "Swap top vendor for an alternative",
    tone: "bg-violet-50 border-violet-200 text-violet-900 hover:bg-violet-100",
  },
] as const;

export function dietBadgeClass(dietaryType?: string): string {
  const t = (dietaryType ?? "").toLowerCase();
  if (t.includes("vegan")) {
    return "bg-emerald-50 text-emerald-800 border-emerald-200";
  }
  if (t.includes("gluten") || t === "gf") {
    return "bg-amber-50 text-amber-900 border-amber-200";
  }
  if (t.includes("halal")) {
    return "bg-sky-50 text-sky-900 border-sky-200";
  }
  if (t.includes("nut")) {
    return "bg-rose-50 text-rose-900 border-rose-200";
  }
  if (t.includes("veg")) {
    return "bg-lime-50 text-lime-900 border-lime-200";
  }
  return "bg-slate-100 text-slate-700 border-slate-200";
}

function formatDietPill(dietaryType?: string): string {
  const t = (dietaryType ?? "standard").trim();
  if (!t || t === "standard") return "Standard";
  if (t === "gf" || t.includes("gluten")) return "Gluten-Free";
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export function AiSummaryPanel({
  reply,
  constraints,
  loading,
  onSubmitFeedback,
  onContinueToCompare,
  compact = false,
}: AiSummaryPanelProps) {
  const [fullScreen, setFullScreen] = useState(false);
  const [feedbackText, setFeedbackText] = useState("");

  useEffect(() => {
    if (!fullScreen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setFullScreen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [fullScreen]);

  const topVendor = reply.pizzerias[0] ?? null;

  const breakdown = useMemo(() => {
    if (!topVendor) return null;
    return buildOrderBreakdown(topVendor, constraints, reply.pizzaCount);
  }, [topVendor, constraints, reply.pizzaCount]);

  async function handleFeedback(text: string) {
    const trimmed = text.trim();
    if (!trimmed || loading) return;
    setFeedbackText("");
    await onSubmitFeedback(trimmed);
  }

  function renderStatusAndMetrics() {
    const isRealistic = reply.budgetRealistic !== false;
    return (
      <div className="flex flex-col gap-3">
        {/* Colour-coded status banner */}
        <div
          className={cn(
            "flex items-start gap-2.5 rounded-md border px-3.5 py-2.5",
            isRealistic
              ? "bg-primary-soft border-forest-emerald text-on-primary-soft"
              : "bg-warning-soft border-warning-border text-on-warning-soft",
          )}
        >
          {isRealistic ? (
            <CheckCircle2
              className="text-forest-emerald mt-0.5 h-4 w-4 shrink-0"
              aria-hidden
            />
          ) : (
            <AlertTriangle
              className="text-warm-amber mt-0.5 h-4 w-4 shrink-0"
              aria-hidden
            />
          )}
          <div className="flex flex-col gap-0.5">
            <span className="font-label text-label-sm font-semibold">
              {isRealistic ? "Budget fits" : "Budget alert"}
            </span>
            {reply.budgetNote && (
              <p className="font-body text-body-sm text-pretty">
                {reply.budgetNote}
              </p>
            )}
          </div>
        </div>

        {/* 3-up quick metric chips */}
        <div className="grid grid-cols-3 gap-2">
          <div className="border-border-subtle bg-card-bg flex flex-col rounded border px-3 py-2">
            <span className="font-label text-label-sm text-slate-muted">
              Pizzas
            </span>
            <span className="font-headline text-headline-md text-slate-ink tabular-nums">
              {reply.pizzaCount ?? "—"}
            </span>
          </div>
          <div className="border-border-subtle bg-card-bg flex flex-col rounded border px-3 py-2">
            <span className="font-label text-label-sm text-slate-muted">
              Ideal
            </span>
            <span className="font-headline text-headline-md text-slate-ink tabular-nums">
              {reply.idealPizzaCount ?? "—"}
            </span>
          </div>
          <div className="border-border-subtle bg-card-bg flex flex-col rounded border px-3 py-2">
            <span className="font-label text-label-sm text-slate-muted">
              Top Est.
            </span>
            <span className="font-headline text-headline-md text-light-primary tabular-nums">
              {topVendor?.estimatedCostAud != null
                ? formatCurrency(topVendor.estimatedCostAud)
                : "—"}
            </span>
          </div>
        </div>

        {/* Applied feedback banner */}
        {reply.appliedFeedback && reply.appliedFeedback.length > 0 && (
          <div className="flex flex-col gap-1.5 rounded-md border border-sky-200 bg-sky-50 px-3 py-2.5 text-sky-900">
            <span className="font-label text-label-sm font-medium">
              Updated from your feedback:
            </span>
            <div className="flex flex-wrap gap-1.5">
              {reply.appliedFeedback.map((item) => (
                <span
                  key={item}
                  className="font-label text-label-sm rounded-full border border-sky-300 bg-white px-2.5 py-0.5 text-sky-900"
                >
                  {item}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  function renderOrderList() {
    if (!breakdown || !topVendor) return null;
    return (
      <div className="border-border-subtle bg-card-bg flex flex-col overflow-hidden rounded-md border">
        <div className="bg-canvas-bg border-border-subtle flex items-center justify-between gap-2 border-b px-3.5 py-2.5">
          <span className="font-label text-label-sm text-slate-ink font-semibold">
            Order Summary ({topVendor.name})
          </span>
          <span className="font-label text-label-sm text-slate-muted tabular-nums">
            {breakdown.totalPizzas} pizzas
          </span>
        </div>

        <ul className="divide-border-subtle divide-y">
          {breakdown.lines.map((line) => (
            <li
              key={line.label}
              className="flex items-center justify-between gap-3 px-3.5 py-2.5"
            >
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <span
                  className={cn(
                    "font-body text-body-sm truncate",
                    line.muted ? "text-slate-muted" : "text-slate-ink",
                  )}
                >
                  {line.label}
                </span>
                {!line.muted && (
                  <span
                    className={cn(
                      "font-label text-label-sm rounded-full border px-2 py-0.5 text-[11px]",
                      dietBadgeClass(line.dietaryType),
                    )}
                  >
                    {formatDietPill(line.dietaryType)}
                  </span>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-3 tabular-nums">
                {!line.muted && (
                  <span className="font-label text-label-sm text-slate-muted">
                    × {line.quantity}
                  </span>
                )}
                <span className="font-label text-label-sm text-slate-ink min-w-[60px] text-right font-semibold">
                  ${line.totalAud.toFixed(2)}
                </span>
              </div>
            </li>
          ))}
        </ul>

        <div className="bg-canvas-bg border-border-subtle flex items-center justify-between border-t px-3.5 py-2.5">
          <span className="font-label text-label-sm text-slate-ink font-semibold">
            Estimated Total
          </span>
          <span className="font-title text-title-md text-light-primary tabular-nums">
            ${breakdown.totalCost.toFixed(2)}
          </span>
        </div>
      </div>
    );
  }

  function renderVendorCards() {
    if (reply.pizzerias.length === 0) return null;
    return (
      <div className="flex flex-col gap-2.5">
        <span className="font-label text-label-sm text-slate-muted">
          Recommended Vendors
        </span>
        {reply.pizzerias.map((p, idx) => {
          const isA = idx === 0;
          const bullets = p.why
            ? p.why
                .split(/\s*·\s*/)
                .map((s) => s.trim())
                .filter(Boolean)
            : [];
          return (
            <div
              key={p.id}
              className={cn(
                "bg-card-bg flex flex-col gap-2 rounded-md border p-3.5",
                isA ? "border-forest-emerald" : "border-border-subtle",
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex flex-col gap-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={cn(
                        "font-label text-label-sm rounded-full border px-2 py-0.5",
                        isA
                          ? "bg-primary-soft border-forest-emerald text-on-primary-soft"
                          : "bg-warning-soft border-warning-border text-on-warning-soft",
                      )}
                    >
                      Option {isA ? "A" : "B"}
                    </span>
                    <span className="font-title text-title-md text-slate-ink">
                      {p.name}
                    </span>
                  </div>
                  {p.address && (
                    <span className="font-body text-body-sm text-slate-muted">
                      {p.address}
                    </span>
                  )}
                </div>
                <div className="shrink-0 text-right tabular-nums">
                  <div className="font-title text-title-md text-slate-ink">
                    {p.estimatedCostAud != null
                      ? formatCurrency(p.estimatedCostAud)
                      : "—"}
                  </div>
                  {p.etaMinutes != null && (
                    <div className="font-label text-label-sm text-slate-muted">
                      {p.etaMinutes} min ETA
                    </div>
                  )}
                </div>
              </div>

              {bullets.length > 0 && (
                <ul className="flex flex-col gap-1">
                  {bullets.map((b) => (
                    <li
                      key={b}
                      className="font-body text-body-sm text-slate-ink flex items-start gap-1.5"
                    >
                      <span
                        className="text-forest-emerald mt-0.5 shrink-0"
                        aria-hidden
                      >
                        •
                      </span>
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              )}

              {p.link && (
                <a
                  href={p.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-label text-label-sm text-forest-emerald inline-flex w-fit items-center gap-1 hover:underline"
                >
                  Open vendor link
                  <ExternalLink className="h-3 w-3" aria-hidden />
                </a>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  function renderFeedbackBar() {
    return (
      <div className="border-border-subtle flex flex-col gap-2.5 border-t pt-3">
        <div className="flex items-center justify-between gap-2">
          <span className="font-label text-label-sm text-slate-ink inline-flex items-center gap-1.5 font-medium">
            <MessageSquarePlus
              className="text-forest-emerald h-4 w-4"
              aria-hidden
            />
            Refine this plan in real time
          </span>
          {loading && (
            <span className="font-label text-label-sm text-forest-emerald inline-flex items-center gap-1">
              <RefreshCw className="h-3 w-3 animate-spin" aria-hidden />
              Updating…
            </span>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {QUICK_FEEDBACK_CHIPS.map((chip) => (
            <button
              key={chip.label}
              type="button"
              disabled={loading}
              onClick={() => void handleFeedback(chip.prompt)}
              className={cn(
                "font-label text-label-sm rounded-full border px-2.5 py-1 transition-colors disabled:opacity-50",
                chip.tone,
              )}
            >
              {chip.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={feedbackText}
            disabled={loading}
            onChange={(e) => setFeedbackText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void handleFeedback(feedbackText);
              }
            }}
            placeholder="e.g. 'add 4 vegan guests', 'avoid Shop B', 'cheaper'"
            className="border-border-subtle bg-card-bg font-body text-body-sm text-slate-ink placeholder:text-slate-muted focus:border-forest-emerald focus:ring-forest-emerald flex-1 rounded border px-3 py-2 focus:ring-1 focus:outline-none disabled:opacity-60"
          />
          <button
            type="button"
            disabled={loading || !feedbackText.trim()}
            onClick={() => void handleFeedback(feedbackText)}
            className="bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-on-primary-soft inline-flex shrink-0 items-center gap-1.5 rounded px-3.5 py-2 transition-colors disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" aria-hidden />
            Update Plan
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="flex flex-col gap-3">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="text-forest-emerald h-4 w-4" aria-hidden />
            <span className="font-title text-title-md text-slate-ink">
              AI Plan Summary
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-label text-label-sm text-slate-muted hidden sm:inline">
              {reply.provider}
            </span>
            <button
              type="button"
              onClick={() => setFullScreen(true)}
              className="border-border-subtle bg-card-bg text-slate-ink hover:bg-light-surface-container-low font-label text-label-sm focus-visible:ring-forest-emerald inline-flex items-center gap-1 rounded border px-2.5 py-1 transition-colors focus-visible:ring-2 focus-visible:outline-none"
            >
              <Maximize2 className="h-3.5 w-3.5" aria-hidden />
              Full Screen
            </button>
          </div>
        </div>

        {renderStatusAndMetrics()}

        <div
          className={cn(
            "flex flex-col gap-3",
            compact && "max-h-[420px] overflow-y-auto pr-0.5",
          )}
        >
          {renderOrderList()}
          {renderVendorCards()}
          {reply.allergyWarning && (
            <div className="bg-warning-soft border-warning-border flex items-start gap-2 rounded-md border p-3">
              <AlertTriangle
                className="text-warm-amber mt-0.5 h-4 w-4 shrink-0"
                aria-hidden
              />
              <p className="font-body text-body-sm text-on-warning-soft">
                {reply.allergyWarning}
              </p>
            </div>
          )}
        </div>

        {renderFeedbackBar()}

        {onContinueToCompare && (
          <button
            type="button"
            onClick={onContinueToCompare}
            className="bg-light-primary text-light-on-primary font-label text-label-md hover:bg-on-primary-soft focus-visible:ring-forest-emerald inline-flex w-full items-center justify-center gap-2 rounded px-4 py-2.5 transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
          >
            Continue to Compare Vendors
            <ArrowRight className="h-4 w-4" aria-hidden />
          </button>
        )}
      </div>

      {/* Full-Screen AI Summary Modal */}
      {fullScreen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Full-screen AI Plan Summary"
          onClick={() => setFullScreen(false)}
          className="bg-slate-ink/45 fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-[2px] sm:p-8"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-card-bg border-border-subtle flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-lg border shadow-xl"
          >
            <header className="border-border-subtle bg-canvas-bg flex items-center justify-between gap-4 border-b px-6 py-4">
              <div className="flex items-center gap-3">
                <CaterWiseLogo variant="mark" size="sm" className="shrink-0" />
                <div>
                  <h2 className="font-headline text-headline-md text-slate-ink">
                    AI Plan Summary — Full View
                  </h2>
                  <p className="font-body text-body-sm text-slate-muted">
                    {reply.provider} · {reply.model}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close full-screen summary"
                onClick={() => setFullScreen(false)}
                className="border-border-subtle bg-card-bg text-slate-muted hover:text-slate-ink hover:bg-light-surface-container-low inline-flex h-9 w-9 items-center justify-center rounded border"
              >
                <X className="h-5 w-5" aria-hidden />
              </button>
            </header>

            <div className="grid flex-1 grid-cols-1 gap-6 overflow-y-auto p-6 lg:grid-cols-2">
              <div className="flex flex-col gap-4">
                {renderStatusAndMetrics()}
                {renderOrderList()}
                {reply.allergyWarning && (
                  <div className="bg-warning-soft border-warning-border flex items-start gap-2 rounded-md border p-3.5">
                    <AlertTriangle
                      className="text-warm-amber mt-0.5 h-4 w-4 shrink-0"
                      aria-hidden
                    />
                    <p className="font-body text-body-sm text-on-warning-soft">
                      {reply.allergyWarning}
                    </p>
                  </div>
                )}
              </div>

              <div className="flex flex-col justify-between gap-4">
                {renderVendorCards()}
                {renderFeedbackBar()}
              </div>
            </div>

            {onContinueToCompare && (
              <footer className="border-border-subtle bg-canvas-bg flex items-center justify-end gap-3 border-t px-6 py-3.5">
                <button
                  type="button"
                  onClick={() => setFullScreen(false)}
                  className="border-border-strong bg-card-bg font-label text-label-md text-slate-ink hover:bg-light-surface-container-low rounded border px-4 py-2"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFullScreen(false);
                    onContinueToCompare();
                  }}
                  className="bg-light-primary text-light-on-primary font-label text-label-md hover:bg-on-primary-soft inline-flex items-center gap-2 rounded px-5 py-2"
                >
                  Continue to Compare Vendors
                  <ArrowRight className="h-4 w-4" aria-hidden />
                </button>
              </footer>
            )}
          </div>
        </div>
      )}
    </>
  );
}
