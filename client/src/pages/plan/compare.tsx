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
import { useMemo } from "react";

import { AiReplyText } from "@/components/planning/AiReplyText";
import { PlanningShell } from "@/components/planning/PlanningShell";
import type { AiPizzeriaOption } from "@/context/PlanningContext";
import { usePlanning } from "@/context/PlanningContext";
import { formatCurrency } from "@/data/mock-plan";
import { displayAiReply } from "@/lib/ai-agent";
import { cn } from "@/lib/utils";

function compareHighlights(
  pizzeria: AiPizzeriaOption,
  budget: number,
  guestCount: number,
  dietarySummary: string,
  pizzaCount: number | null,
): { icon: "check" | "warning"; text: string }[] {
  const items: { icon: "check" | "warning"; text: string }[] = [];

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
      text: `Consider dietary tags from your form: ${dietarySummary}`,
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

export default function VendorComparePage() {
  const router = useRouter();
  const {
    draft,
    submittedConstraints,
    updateDraft,
    constraintsSummary,
    dietarySummary,
    aiAgentReply,
  } = usePlanning();
  const constraints = submittedConstraints ?? draft;

  const pizzerias = aiAgentReply?.pizzerias ?? [];
  const pizzaCount = aiAgentReply?.pizzaCount ?? null;

  const ranked = useMemo(() => {
    const budget = constraints.budget;
    return [...pizzerias]
      .map((p, index) => {
        let score = 0;
        if (p.estimatedCostAud != null && budget > 0) {
          const under = budget - p.estimatedCostAud;
          score +=
            under >= 0
              ? 40 + Math.min(under / Math.max(budget, 1), 1) * 20
              : -20;
        }
        if (p.etaMinutes != null) {
          score += Math.max(0, 30 - p.etaMinutes / 2);
        }
        if (p.link) score += 5;
        if (p.why) score += 5;
        return {
          pizzeria: p,
          score,
          option: (index === 0 ? "A" : "B") as "A" | "B",
        };
      })
      .sort((a, b) => b.score - a.score)
      .map((row, index) => ({
        ...row,
        option: (index === 0 ? "A" : "B") as "A" | "B",
        badge:
          index === 0 ? "Best match to your form" : "Alternative trade-off",
        badgeTone: (index === 0 ? "primary" : "warning") as
          "primary" | "warning",
      }));
  }, [pizzerias, constraints.budget]);

  function selectVendor(id: string, label: string) {
    updateDraft({ selectedVendorId: id, selectedVendorLabel: label });
    router.push("/plan/action");
  }

  return (
    <>
      <Head>
        <title>Compare Trade-offs — CaterWise</title>
      </Head>
      <PlanningShell step={2}>
        <main className="mx-auto flex w-full max-w-[1280px] flex-1 flex-col gap-6 px-4 py-8 sm:px-8">
          <section
            aria-label="Locked event constraints"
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
                Compare 2 nearby pizzerias
              </h1>
              <span className="font-body text-body-sm text-slate-muted">
                Ranked from your form for {constraints.location || "your venue"}
              </span>
            </div>

            {ranked.length < 2 ? (
              <div className="border-border-subtle bg-card-bg flex flex-col gap-3 rounded-md border p-6">
                <p className="font-body text-body-md text-slate-muted">
                  Need 2 AI pizzeria options from Proceed before comparing. Go
                  back, press Proceed, then Continue to vendors.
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
                  return (
                    <article
                      key={p.id}
                      className={cn(
                        "bg-card-bg flex h-full flex-col justify-between gap-5 rounded-md border p-6",
                        isA ? "border-forest-emerald" : "border-border-subtle",
                      )}
                    >
                      <div className="flex flex-col gap-4">
                        <div className="flex items-center justify-between gap-3">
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
                          <span className="font-label text-label-sm text-slate-muted">
                            Option {row.option}
                          </span>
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
                            <div className="font-label text-label-sm text-slate-muted tabular-nums">
                              {p.etaMinutes != null
                                ? `${p.etaMinutes} min ETA`
                                : "ETA n/a"}
                            </div>
                          </div>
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
                            Open pizzeria link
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
            {aiAgentReply && (
              <section
                aria-label="AI agent reply"
                className="border-border-subtle bg-card-bg flex flex-col gap-3 rounded-md border p-5"
              >
                <header className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles
                      className="text-forest-emerald h-4 w-4"
                      aria-hidden
                    />
                    <h2 className="font-title text-title-md text-slate-ink">
                      AI research notes
                    </h2>
                  </div>
                  <span className="font-label text-label-sm text-slate-muted">
                    {aiAgentReply.provider} · {aiAgentReply.model}
                  </span>
                </header>
                <AiReplyText
                  text={displayAiReply(aiAgentReply.reply)}
                  className="max-h-80 overflow-y-auto"
                />
              </section>
            )}

            <aside className="lg:sticky lg:top-24">
              <article className="border-border-subtle bg-card-bg flex flex-col gap-5 rounded-md border p-6">
                <header className="border-border-subtle flex items-center gap-2.5 border-b pb-4">
                  <ClipboardCheck
                    className="text-forest-emerald h-6 w-6"
                    aria-hidden
                  />
                  <h2 className="font-headline text-headline-md text-slate-ink">
                    Form-based comparison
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
                      Dietary
                    </span>
                    <span className="font-label text-label-sm text-right">
                      {dietarySummary || "None tagged"}
                    </span>
                  </li>
                  <li className="flex items-center justify-between gap-2">
                    <span className="font-body text-body-sm text-slate-ink">
                      Pizzas (AI)
                    </span>
                    <span className="font-label text-label-sm tabular-nums">
                      {pizzaCount ?? "—"}
                    </span>
                  </li>
                </ul>

                <p className="font-body text-body-sm text-slate-muted text-pretty">
                  Option A is ranked using your budget, delivery ETA, and how
                  well each pizzeria fits the event details from Proceed.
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
