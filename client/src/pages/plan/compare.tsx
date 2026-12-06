import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  Lock,
  Sparkles,
} from "lucide-react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { useMemo, useState } from "react";

import { AiSummaryPanel } from "@/components/planning/AiSummaryPanel";
import { PlanningShell } from "@/components/planning/PlanningShell";
import { useAiSettings } from "@/context/AiSettingsContext";
import type {
  AiAgentPayload,
  AiPizzeriaOption,
} from "@/context/PlanningContext";
import { usePlanning } from "@/context/PlanningContext";
import {
  AGE_OPTIONS,
  DURATION_OPTIONS,
  formatCurrency,
} from "@/data/mock-plan";
import {
  callAiAgent,
  callPlanningEngine,
  PROCEED_AGENT_PROMPT,
} from "@/lib/ai-agent";
import { checkAllergyWarning } from "@/lib/engine/planner";
import { cn } from "@/lib/utils";

type SortKey = "match" | "cost" | "eta";

function compareHighlights(
  pizzeria: AiPizzeriaOption,
  budget: number,
  guestCount: number,
  dietarySummary: string,
  pizzaCount: number | null,
): { icon: "check" | "warning"; text: string }[] {
  const items: { icon: "check" | "warning"; text: string }[] = [];

  if (pizzeria.warnings && pizzeria.warnings.length > 0) {
    for (const warning of pizzeria.warnings) {
      items.push({ icon: "warning", text: warning });
    }
  }

  if (pizzeria.why) {
    items.push({ icon: "check", text: pizzeria.why });
  }

  if (pizzeria.estimatedCostAud != null && budget > 0) {
    const under = budget - pizzeria.estimatedCostAud;
    if (under >= 0) {
      items.push({
        icon: "check",
        text: `Fits budget — about ${formatCurrency(under)} under $${budget.toLocaleString()}`,
      });
    } else {
      items.push({
        icon: "warning",
        text: `About ${formatCurrency(Math.abs(under))} over your $${budget.toLocaleString()} budget`,
      });
    }
  }

  if (pizzaCount != null && guestCount > 0) {
    items.push({
      icon: "check",
      text: `Sized for ~${pizzaCount} pizzas / ${guestCount} guests`,
    });
  }

  if (dietarySummary) {
    items.push({
      icon: "check",
      text: `Dietary allocations: ${dietarySummary}`,
    });
  }

  if (pizzeria.address) {
    items.push({
      icon: "check",
      text: `Near venue — ${pizzeria.address}`,
    });
  }

  return items.slice(0, 4);
}

function scoreVendor(p: AiPizzeriaOption, budget: number): number {
  let score = 0;
  if (p.estimatedCostAud != null && budget > 0) {
    const under = budget - p.estimatedCostAud;
    score +=
      under >= 0 ? 40 + Math.min(under / Math.max(budget, 1), 1) * 20 : -20;
  }
  if (p.etaMinutes != null) {
    score += Math.max(0, 30 - p.etaMinutes / 2);
  }
  if (p.warnings && p.warnings.length > 0) {
    score -= 15 * p.warnings.length;
  }
  if (p.link) score += 5;
  if (p.why) score += 5;
  return score;
}

function sortVendors(
  items: AiPizzeriaOption[],
  sortBy: SortKey,
  budget: number,
): AiPizzeriaOption[] {
  return [...items].sort((a, b) => {
    if (sortBy === "cost") {
      return (
        (a.estimatedCostAud ?? Infinity) - (b.estimatedCostAud ?? Infinity)
      );
    }
    if (sortBy === "eta") {
      return (a.etaMinutes ?? Infinity) - (b.etaMinutes ?? Infinity);
    }
    return scoreVendor(b, budget) - scoreVendor(a, budget);
  });
}

export default function VendorComparePage() {
  const router = useRouter();
  const {
    draft,
    submittedConstraints,
    aiAgentPayload,
    updateDraft,
    constraintsSummary,
    dietarySummary,
    aiAgentReply,
    setAiAgentReply,
  } = usePlanning();
  const { connected: aiConnected, settings: aiSettings } = useAiSettings();
  const [sortBy, setSortBy] = useState<SortKey>("match");
  const [feedbackLoading, setFeedbackLoading] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  const constraints = submittedConstraints ?? draft;
  const pizzerias = aiAgentReply?.pizzerias ?? [];
  const otherVendors = aiAgentReply?.otherVendors ?? [];
  const pizzaCount = aiAgentReply?.pizzaCount ?? null;

  const ranked = useMemo(() => {
    const sorted = sortVendors(pizzerias, sortBy, constraints.budget);
    return sorted.map((p, index) => ({
      pizzeria: p,
      option: (index === 0 ? "A" : "B") as "A" | "B",
      badge: index === 0 ? "AI Top Pick — Best Match" : "Alternative Trade-off",
      badgeTone: (index === 0 ? "primary" : "warning") as "primary" | "warning",
    }));
  }, [pizzerias, sortBy, constraints.budget]);

  const sortedOthers = useMemo(
    () => sortVendors(otherVendors, sortBy, constraints.budget),
    [otherVendors, sortBy, constraints.budget],
  );

  const activeDietary = useMemo(
    () => constraints.dietary.filter((d) => d.active && d.count > 0),
    [constraints.dietary],
  );

  const allergyNotice =
    aiAgentReply?.allergyWarning ?? checkAllergyWarning(constraints);

  function selectVendor(id: string, label: string) {
    updateDraft({ selectedVendorId: id, selectedVendorLabel: label });
    void router.push("/plan/action");
  }

  async function onSubmitFeedback(feedback: string) {
    if (feedbackLoading) return;
    setFeedbackError(null);
    setFeedbackLoading(true);
    try {
      const payload: AiAgentPayload = aiAgentPayload ?? {
        ...constraints,
        uploadedFiles: draft.uploadedFiles,
        uploadedFileSummary: draft.uploadedFileSummary ?? "",
        ageLabel:
          AGE_OPTIONS.find((o) => o.value === constraints.ageFactor)?.label ??
          AGE_OPTIONS[0].label,
        durationLabel:
          DURATION_OPTIONS.find((o) => o.value === constraints.durationFactor)
            ?.label ?? DURATION_OPTIONS[0].label,
        submittedAt: new Date().toISOString(),
      };
      const history = aiAgentReply?.feedbackHistory ?? [];
      const result = aiConnected
        ? await callAiAgent({
            settings: aiSettings,
            context: payload,
            prompt: PROCEED_AGENT_PROMPT,
            feedback,
            feedbackHistory: history,
            previousReply: aiAgentReply,
          })
        : await callPlanningEngine(payload, {
            feedback,
            feedbackHistory: history,
            previousReply: aiAgentReply,
          });
      if (!result.ok) {
        setFeedbackError(result.error);
        return;
      }
      setAiAgentReply(result.reply);
    } catch (err) {
      setFeedbackError(
        err instanceof Error ? err.message : "Failed to update plan",
      );
    } finally {
      setFeedbackLoading(false);
    }
  }

  return (
    <>
      <Head>
        <title>Compare Trade-offs — CaterWise</title>
      </Head>
      <PlanningShell step={2}>
        <main className="mx-auto flex w-full max-w-[1280px] flex-1 flex-col gap-6 px-4 py-8 sm:px-8">
          <section
            aria-label="Locked event constraints and sorting"
            className="border-border-subtle bg-card-bg flex flex-wrap items-center justify-between gap-4 rounded-md border px-5 py-3.5"
          >
            <div className="flex flex-wrap items-center gap-3">
              <Lock className="text-forest-emerald h-5 w-5" aria-hidden />
              <p className="font-body text-body-md text-slate-ink tabular-nums">
                {constraintsSummary}
              </p>
              <Link
                href="/plan"
                className="font-label text-label-md text-light-primary focus-visible:ring-forest-emerald rounded-sm hover:underline focus-visible:ring-2 focus-visible:outline-none"
              >
                Edit
              </Link>
              {aiAgentPayload && aiAgentPayload.uploadedFiles.length > 0 && (
                <span className="border-border-subtle bg-light-surface-container-low font-label text-label-sm text-slate-muted rounded-full border px-2.5 py-0.5">
                  From brief / sheet ({aiAgentPayload.uploadedFiles.length})
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {pizzaCount != null && (
                <span className="font-label text-label-md text-on-primary-soft bg-primary-soft rounded-full px-3 py-1.5 tabular-nums">
                  Number of pizza: {pizzaCount}
                </span>
              )}
              {aiAgentReply?.budgetRealistic === false && (
                <span className="font-label text-label-md text-on-warning-soft bg-warning-soft rounded-full px-3 py-1.5">
                  Budget not realistic
                </span>
              )}
              <div
                role="group"
                aria-label="Sort local vendors"
                className="flex flex-wrap items-center gap-1.5"
              >
                {(
                  [
                    { key: "match", label: "Best Overall Match" },
                    { key: "cost", label: "Lowest Cost" },
                    { key: "eta", label: "Fastest Delivery" },
                  ] as const
                ).map((pill) => {
                  const active = sortBy === pill.key;
                  return (
                    <button
                      key={pill.key}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSortBy(pill.key)}
                      className={cn(
                        "font-label text-label-sm inline-flex items-center rounded-full border px-3 py-1.5 transition-colors",
                        active
                          ? "bg-primary-soft border-forest-emerald text-on-primary-soft"
                          : "bg-card-bg border-border-subtle text-slate-muted hover:text-slate-ink hover:bg-light-surface-container-low",
                      )}
                    >
                      {pill.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {aiAgentReply?.budgetNote && (
            <p
              className={cn(
                "font-body text-body-md rounded-md border px-4 py-3 text-pretty",
                aiAgentReply.budgetRealistic === false
                  ? "bg-warning-soft border-warning-border text-on-warning-soft"
                  : "bg-primary-soft border-forest-emerald text-on-primary-soft",
              )}
            >
              {aiAgentReply.budgetNote}
            </p>
          )}

          <section
            aria-labelledby="fork-heading"
            className="flex flex-col gap-3"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h1
                id="fork-heading"
                className="font-headline text-headline-lg text-slate-ink"
              >
                AI Fork in the Road
              </h1>
              <span className="font-body text-body-sm text-slate-muted">
                Top trade-off paths for {constraints.location || "your venue"}
              </span>
            </div>

            {ranked.length < 2 ? (
              <div className="border-border-subtle bg-card-bg flex flex-col gap-3 rounded-md border p-6">
                <p className="font-body text-body-md text-slate-muted">
                  No vendor recommendations generated yet. Go back to Event
                  Constraints and press Proceed to calculate portions and rank
                  nearby vendors.
                </p>
                <Link
                  href="/plan"
                  className="font-label text-label-md text-light-primary underline underline-offset-2"
                >
                  Back to event constraints
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-1 items-stretch gap-6 md:grid-cols-2">
                {ranked.map((row) => {
                  const isA = row.option === "A";
                  const p = row.pizzeria;
                  const highlights = compareHighlights(
                    p,
                    constraints.budget,
                    constraints.guestCount,
                    dietarySummary,
                    pizzaCount,
                  );
                  const budgetDiff =
                    p.estimatedCostAud != null && constraints.budget > 0
                      ? constraints.budget - p.estimatedCostAud
                      : null;

                  return (
                    <article
                      key={p.id}
                      className={cn(
                        "bg-card-bg flex h-full flex-col justify-between gap-5 rounded-md border p-6",
                        isA ? "border-forest-emerald" : "border-border-subtle",
                      )}
                    >
                      <div className="flex flex-col gap-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span
                            className={cn(
                              "font-label text-label-sm inline-flex items-center gap-1.5 rounded-full border px-3 py-1",
                              row.badgeTone === "primary"
                                ? "bg-primary-soft border-forest-emerald text-on-primary-soft"
                                : "bg-warning-soft border-warning-border text-on-warning-soft",
                            )}
                          >
                            {row.badgeTone === "primary" ? (
                              <Sparkles
                                className="text-forest-emerald h-3.5 w-3.5"
                                aria-hidden
                              />
                            ) : (
                              <AlertTriangle
                                className="text-warm-amber h-3.5 w-3.5"
                                aria-hidden
                              />
                            )}
                            {row.badge}
                          </span>
                          <div className="flex items-center gap-2">
                            {p.dataStatus === "simulated" && (
                              <span className="border-border-subtle bg-light-surface-container-low font-label text-label-sm text-slate-muted rounded-full border px-2 py-0.5">
                                Perth dataset
                              </span>
                            )}
                            <span className="font-label text-label-sm text-slate-muted">
                              Option {row.option}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-baseline justify-between gap-4">
                          <div className="flex flex-col gap-0.5">
                            <h2 className="font-headline text-headline-md text-slate-ink">
                              {p.name}
                            </h2>
                            <p className="font-body text-body-sm text-slate-muted">
                              {p.address || "Address from AI research"}
                            </p>
                          </div>
                          <div className="shrink-0 text-right">
                            <div className="font-headline text-headline-lg text-slate-ink tabular-nums">
                              {p.estimatedCostAud != null
                                ? formatCurrency(p.estimatedCostAud)
                                : "—"}
                            </div>
                            {budgetDiff != null ? (
                              <div
                                className={cn(
                                  "font-label text-label-sm tabular-nums",
                                  budgetDiff >= 0
                                    ? "text-on-primary-soft"
                                    : "text-on-warning-soft",
                                )}
                              >
                                {budgetDiff >= 0
                                  ? `${formatCurrency(budgetDiff)} under budget`
                                  : `${formatCurrency(Math.abs(budgetDiff))} over budget`}
                              </div>
                            ) : (
                              <div className="font-label text-label-sm text-slate-muted tabular-nums">
                                {p.etaMinutes != null
                                  ? `${p.etaMinutes} min ETA`
                                  : "ETA n/a"}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="bg-canvas-bg border-border-subtle flex flex-wrap items-center justify-between gap-2 rounded border px-3.5 py-2.5">
                          <span className="font-body text-body-sm text-slate-ink tabular-nums">
                            {p.distanceKm != null
                              ? `${p.distanceKm} km · `
                              : ""}
                            {p.etaMinutes != null
                              ? `${p.etaMinutes} min delivery ETA`
                              : "Delivery ETA n/a"}
                          </span>
                          {p.rating != null && (
                            <span className="font-label text-label-sm text-slate-muted tabular-nums">
                              {p.rating.toFixed(1)} ★ rating
                            </span>
                          )}
                        </div>

                        <ul className="flex flex-col gap-2">
                          {highlights.map((item) => (
                            <li
                              key={item.text}
                              className="flex items-start gap-2"
                            >
                              {item.icon === "check" ? (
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
                              <span className="font-body text-body-md text-slate-ink">
                                {item.text}
                              </span>
                            </li>
                          ))}
                        </ul>

                        {p.link && (
                          <a
                            href={p.link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-label text-label-md text-forest-emerald inline-flex items-center gap-1.5 underline underline-offset-2"
                          >
                            Open pizzeria map / link
                            <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                          </a>
                        )}
                      </div>

                      <footer className="border-border-subtle border-t pt-2">
                        <button
                          type="button"
                          onClick={() =>
                            selectVendor(
                              p.id,
                              `${p.name} (Option ${row.option})`,
                            )
                          }
                          className={cn(
                            "font-label text-label-lg focus-visible:ring-forest-emerald inline-flex w-full items-center justify-center gap-2 rounded px-5 py-2.5 transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none",
                            isA
                              ? "bg-light-primary text-light-on-primary hover:bg-on-primary-soft"
                              : "bg-card-bg border-border-strong text-slate-ink hover:bg-light-surface-container-low border",
                          )}
                        >
                          Select Option {row.option}
                          {isA && (
                            <ArrowRight className="h-4 w-4" aria-hidden />
                          )}
                        </button>
                      </footer>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,65fr)_minmax(0,35fr)]">
            <div className="flex flex-col gap-6">
              {sortedOthers.length > 0 && (
                <section
                  aria-labelledby="other-vendors-heading"
                  className="flex flex-col gap-3"
                >
                  <div className="flex items-baseline justify-between">
                    <h2
                      id="other-vendors-heading"
                      className="font-headline text-headline-md text-slate-ink"
                    >
                      All Qualifying Local Vendors
                    </h2>
                    <span className="font-body text-body-sm text-slate-muted tabular-nums">
                      {sortedOthers.length} additional Perth vendor
                      {sortedOthers.length === 1 ? "" : "s"}
                    </span>
                  </div>

                  <div className="flex flex-col gap-3">
                    {sortedOthers.map((v) => {
                      const hasWarn = Boolean(
                        v.warnings && v.warnings.length > 0,
                      );
                      return (
                        <article
                          key={v.id}
                          className="border-border-subtle bg-card-bg flex flex-col gap-3 rounded-md border p-5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-4">
                            <div className="flex flex-col gap-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="font-title text-title-md text-slate-ink">
                                  {v.name}
                                </h3>
                                {v.rating != null && (
                                  <span className="border-border-subtle bg-light-surface-container-low font-label text-label-sm text-slate-muted rounded-full border px-2.5 py-0.5 tabular-nums">
                                    {v.rating.toFixed(1)} ★
                                  </span>
                                )}
                                <span
                                  className={cn(
                                    "font-label text-label-sm rounded-full px-2.5 py-0.5",
                                    hasWarn
                                      ? "bg-warning-soft text-on-warning-soft"
                                      : "bg-primary-soft text-on-primary-soft",
                                  )}
                                >
                                  {hasWarn
                                    ? "Dietary Check Needed"
                                    : "Dietary Match"}
                                </span>
                              </div>
                              <p className="font-body text-body-sm text-slate-muted">
                                {v.address}
                              </p>
                            </div>

                            <div className="flex items-center gap-4">
                              <div className="text-right">
                                <div className="font-title text-title-md text-slate-ink tabular-nums">
                                  {v.estimatedCostAud != null
                                    ? formatCurrency(v.estimatedCostAud)
                                    : "—"}
                                </div>
                                <div className="font-body text-body-sm text-slate-muted tabular-nums">
                                  {v.etaMinutes != null
                                    ? `${v.etaMinutes} min • Delivery`
                                    : "Delivery"}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => selectVendor(v.id, v.name)}
                                className="bg-card-bg border-border-subtle text-slate-ink hover:bg-light-surface-container-low hover:border-border-strong font-label text-label-md focus-visible:ring-forest-emerald rounded border px-3.5 py-2 transition-colors focus-visible:ring-2 focus-visible:outline-none"
                              >
                                Choose Vendor
                              </button>
                            </div>
                          </div>

                          <div className="border-border-subtle flex items-start gap-2 border-t pt-2">
                            {hasWarn ? (
                              <AlertTriangle
                                className="text-warm-amber mt-0.5 h-4 w-4 shrink-0"
                                aria-hidden
                              />
                            ) : (
                              <CheckCircle2
                                className="text-forest-emerald mt-0.5 h-4 w-4 shrink-0"
                                aria-hidden
                              />
                            )}
                            <p className="font-body text-body-sm text-slate-muted">
                              {hasWarn ? v.warnings?.[0] : v.why}
                            </p>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>
              )}

              {aiAgentReply && (
                <section
                  aria-label="AI plan summary and feedback"
                  className="border-border-subtle bg-card-bg flex flex-col gap-3 rounded-md border p-5"
                >
                  {feedbackError && (
                    <p className="font-body text-body-sm text-on-error-soft">
                      {feedbackError}
                    </p>
                  )}
                  <AiSummaryPanel
                    reply={aiAgentReply}
                    constraints={constraints}
                    loading={feedbackLoading}
                    onSubmitFeedback={onSubmitFeedback}
                  />
                </section>
              )}
            </div>

            <aside className="lg:sticky lg:top-24">
              <article className="border-border-subtle bg-card-bg flex flex-col gap-5 rounded-md border p-6">
                <header className="border-border-subtle flex items-center gap-2.5 border-b pb-4">
                  <ClipboardCheck
                    className="text-forest-emerald h-6 w-6"
                    aria-hidden
                  />
                  <h2 className="font-headline text-headline-md text-slate-ink">
                    Dietary &amp; Quantity Audit
                  </h2>
                </header>

                <ul className="bg-canvas-bg border-border-subtle flex flex-col gap-2 rounded border p-3.5">
                  <li className="flex items-center justify-between gap-2">
                    <span className="font-body text-body-sm text-slate-ink">
                      Guests
                    </span>
                    <span className="font-label text-label-sm tabular-nums">
                      {constraints.guestCount}
                    </span>
                  </li>
                  <li className="flex items-center justify-between gap-2">
                    <span className="font-body text-body-sm text-slate-ink">
                      Budget
                    </span>
                    <span className="font-label text-label-sm tabular-nums">
                      {constraints.budget > 0
                        ? formatCurrency(constraints.budget)
                        : "—"}
                    </span>
                  </li>
                  <li className="flex items-center justify-between gap-2">
                    <span className="font-body text-body-sm text-slate-ink">
                      Venue
                    </span>
                    <span className="font-label text-label-sm text-right">
                      {constraints.location || "—"}
                    </span>
                  </li>
                  <li className="flex items-center justify-between gap-2">
                    <span className="font-body text-body-sm text-slate-ink">
                      Recommended Pizzas
                    </span>
                    <span className="font-label text-label-sm tabular-nums">
                      {pizzaCount ?? "—"}
                    </span>
                  </li>
                  {activeDietary.map((d) => (
                    <li
                      key={d.id}
                      className="border-border-subtle flex items-center justify-between gap-2 border-t pt-1.5"
                    >
                      <span className="font-body text-body-sm text-slate-ink">
                        {d.name}
                      </span>
                      <span className="font-label text-label-sm tabular-nums">
                        {d.count} guests
                      </span>
                    </li>
                  ))}
                </ul>

                {allergyNotice && (
                  <div
                    role="note"
                    className="bg-warning-soft border-warning-border flex items-start gap-2.5 rounded border p-3.5"
                  >
                    <AlertTriangle
                      className="text-warm-amber mt-0.5 h-4 w-4 shrink-0"
                      aria-hidden
                    />
                    <p className="font-body text-body-sm text-on-warning-soft text-pretty">
                      {allergyNotice}
                    </p>
                  </div>
                )}

                <p className="font-body text-body-sm text-slate-muted text-pretty">
                  Option A is ranked using your budget ceiling, dietary
                  coverage, delivery ETA, and venue distance.
                </p>

                {draft.selectedVendorLabel && (
                  <div className="bg-primary-soft border-forest-emerald flex items-center justify-between gap-2 rounded border p-3">
                    <span className="font-label text-label-sm text-on-primary-soft">
                      Selected: {draft.selectedVendorLabel}
                    </span>
                    <CheckCircle2
                      className="text-forest-emerald h-4 w-4"
                      aria-hidden
                    />
                  </div>
                )}
              </article>
            </aside>
          </div>
        </main>
      </PlanningShell>
    </>
  );
}
