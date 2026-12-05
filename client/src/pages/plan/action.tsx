import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Phone,
  Share,
  Store,
  X,
} from "lucide-react";
import Head from "next/head";
import { useRouter } from "next/router";
import { useMemo, useState } from "react";

import { PlanningShell } from "@/components/planning/PlanningShell";
import { usePlanning } from "@/context/PlanningContext";
import {
  FORK_OPTIONS,
  formatCurrency,
  ORDER_LINES,
  ORDER_SCRIPT,
  VENDOR_LIST,
} from "@/data/mock-plan";
import { cn } from "@/lib/utils";

export default function VendorActionPlanPage() {
  const router = useRouter();
  const { draft, constraintsSummary } = usePlanning();
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [copied, setCopied] = useState(false);
  const [exported, setExported] = useState(false);

  const selected = useMemo(() => {
    return (
      FORK_OPTIONS.find((v) => v.id === draft.selectedVendorId) ??
      VENDOR_LIST.find((v) => v.id === draft.selectedVendorId) ??
      FORK_OPTIONS[0]
    );
  }, [draft.selectedVendorId]);

  const underBudget = Math.max(0, draft.budget - selected.cost);

  async function copyScript() {
    try {
      await navigator.clipboard.writeText(ORDER_SCRIPT);
    } catch {
      /* ignore */
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  function exportPlan() {
    setExported(true);
    window.setTimeout(() => setExported(false), 3000);
  }

  return (
    <>
      <Head>
        <title>Vendor Action Plan — CaterWise</title>
      </Head>
      <PlanningShell step={3}>
        <div className="relative flex min-h-0 flex-1 flex-col">
          <main
            className={cn(
              "mx-auto flex w-full max-w-[1280px] flex-1 flex-col gap-6 px-4 py-8 sm:px-8",
              drawerOpen && "pointer-events-none select-none",
            )}
            aria-hidden={drawerOpen}
          >
            <section className="border-border-subtle bg-card-bg flex flex-wrap items-center justify-between gap-4 rounded-md border px-5 py-3.5">
              <div className="flex items-center gap-3">
                <CheckCircle2
                  className="text-forest-emerald h-5 w-5"
                  aria-hidden
                />
                <p className="font-body text-body-md text-slate-ink tabular-nums">
                  {constraintsSummary}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="bg-primary-soft border-forest-emerald text-on-primary-soft font-label text-label-sm rounded-full border px-3 py-1.5">
                  Best Overall Match
                </span>
                <span className="border-border-subtle text-slate-muted font-label text-label-sm rounded-full border px-3 py-1.5">
                  Lowest Cost
                </span>
                <span className="border-border-subtle text-slate-muted font-label text-label-sm rounded-full border px-3 py-1.5">
                  Fastest Delivery
                </span>
              </div>
            </section>

            <section className="flex flex-col gap-3">
              <h2 className="font-headline text-headline-lg text-slate-ink">
                AI Fork in the Road
              </h2>
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                {FORK_OPTIONS.map((option) => {
                  const isA = option.isForkOption === "A";
                  return (
                    <article
                      key={option.id}
                      className={cn(
                        "bg-card-bg flex flex-col gap-4 rounded-md border p-6",
                        isA ? "border-forest-emerald" : "border-border-subtle",
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={cn(
                            "font-label text-label-sm rounded-full border px-3 py-1",
                            option.badgeTone === "primary"
                              ? "bg-primary-soft border-forest-emerald text-on-primary-soft"
                              : "bg-warning-soft border-warning-border text-on-warning-soft",
                          )}
                        >
                          {option.badge}
                        </span>
                        <span className="font-label text-label-sm text-slate-muted">
                          Option {option.isForkOption}
                        </span>
                      </div>
                      <div className="flex items-baseline justify-between gap-4">
                        <div>
                          <h3 className="font-headline text-headline-md text-slate-ink">
                            {option.name}
                          </h3>
                          <p className="font-body text-body-sm text-slate-muted">
                            {option.subtitle}
                          </p>
                        </div>
                        <div className="text-right">
                          <div className="font-headline text-headline-lg text-slate-ink tabular-nums">
                            {formatCurrency(option.cost)}
                          </div>
                          <div className="font-label text-label-sm text-on-primary-soft tabular-nums">
                            {option.underBudgetLabel}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (isA) setDrawerOpen(true);
                          else router.push("/plan/compare");
                        }}
                        className={cn(
                          "font-label text-label-lg w-full rounded py-2.5",
                          isA
                            ? "bg-light-primary text-light-on-primary"
                            : "bg-card-bg border-border-strong text-slate-ink border",
                        )}
                      >
                        Select Option {option.isForkOption}
                      </button>
                    </article>
                  );
                })}
              </div>
            </section>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,70fr)_minmax(0,30fr)]">
              <div className="flex flex-col gap-3">
                <div className="border-border-subtle bg-card-bg h-24 rounded-md border p-5" />
                <div className="border-border-subtle bg-card-bg h-24 rounded-md border p-5" />
                <div className="border-border-subtle bg-card-bg h-24 rounded-md border p-5" />
              </div>
              <div className="border-border-subtle bg-card-bg h-80 rounded-md border p-6" />
            </div>
          </main>

          {drawerOpen && (
            <div
              className="bg-slate-ink/15 fixed inset-0 z-30 transition-opacity"
              onClick={() => setDrawerOpen(false)}
              aria-hidden
            />
          )}

          <aside
            role="dialog"
            aria-modal="true"
            aria-labelledby="drawer-title"
            className={cn(
              "border-border-subtle bg-card-bg fixed inset-y-0 right-0 z-40 flex w-full max-w-[560px] flex-col border-l transition-transform duration-200",
              drawerOpen ? "translate-x-0" : "translate-x-full",
            )}
          >
            <header className="border-border-subtle flex shrink-0 items-start justify-between gap-4 border-b px-6 py-5">
              <div className="flex flex-col gap-1.5">
                <h1
                  id="drawer-title"
                  className="font-headline text-headline-lg text-slate-ink"
                >
                  Your Finalized Catering Plan
                </h1>
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="font-title text-title-md text-slate-ink">
                    {selected.name}
                  </span>
                  <span className="text-slate-muted" aria-hidden>
                    •
                  </span>
                  <span className="font-title text-title-md text-light-primary tabular-nums">
                    {formatCurrency(selected.cost)}
                  </span>
                  <span className="bg-primary-soft text-on-primary-soft font-label text-label-sm rounded-full px-2 py-0.5 tabular-nums">
                    {formatCurrency(underBudget)} under budget
                  </span>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close drawer"
                onClick={() => setDrawerOpen(false)}
                className="border-border-subtle bg-card-bg text-slate-muted hover:text-slate-ink hover:bg-light-surface-container-low focus-visible:ring-forest-emerald inline-flex h-9 w-9 shrink-0 items-center justify-center rounded border transition-colors focus-visible:ring-2 focus-visible:outline-none"
              >
                <X className="h-5 w-5" aria-hidden />
              </button>
            </header>

            <div className="flex flex-1 flex-col gap-6 overflow-y-auto px-6 py-6">
              <section
                aria-labelledby="order-breakdown-heading"
                className="flex flex-col gap-3"
              >
                <div className="flex items-center justify-between">
                  <h2
                    id="order-breakdown-heading"
                    className="font-title text-title-md text-slate-ink"
                  >
                    1. Exact Order Breakdown
                  </h2>
                  <span className="font-label text-label-sm text-slate-muted tabular-nums">
                    95 total portions
                  </span>
                </div>

                <div className="border-border-subtle bg-card-bg overflow-hidden rounded-md border">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr className="bg-canvas-bg border-border-subtle border-b">
                        <th
                          scope="col"
                          className="font-label text-label-sm text-slate-muted px-4 py-2.5"
                        >
                          Item & Quantity
                        </th>
                        <th
                          scope="col"
                          className="font-label text-label-sm text-slate-muted px-3 py-2.5 text-right tabular-nums"
                        >
                          Unit
                        </th>
                        <th
                          scope="col"
                          className="font-label text-label-sm text-slate-muted px-4 py-2.5 text-right tabular-nums"
                        >
                          Total
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-border-subtle divide-y">
                      {ORDER_LINES.map((line) => (
                        <tr key={line.label}>
                          <td
                            className={cn(
                              "font-body text-body-sm px-4 py-3 tabular-nums",
                              line.muted
                                ? "text-slate-muted"
                                : "text-slate-ink",
                            )}
                          >
                            {line.label}
                          </td>
                          <td className="font-body text-body-sm text-slate-muted px-3 py-3 text-right tabular-nums">
                            {line.unit}
                          </td>
                          <td className="font-label text-label-sm text-slate-ink px-4 py-3 text-right tabular-nums">
                            {line.total}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-canvas-bg border-border-subtle border-t">
                        <th
                          scope="row"
                          colSpan={2}
                          className="font-label text-label-md text-slate-ink px-4 py-3"
                        >
                          Total Estimated Cost
                        </th>
                        <td className="font-headline text-headline-md text-slate-ink px-4 py-3 text-right tabular-nums">
                          {formatCurrency(selected.cost)}.00
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </section>

              <section
                aria-labelledby="fulfillment-heading"
                className="flex flex-col gap-3"
              >
                <h2
                  id="fulfillment-heading"
                  className="font-title text-title-md text-slate-ink"
                >
                  2. Where & How to Buy
                </h2>
                <div className="bg-canvas-bg border-border-subtle flex flex-col gap-3.5 rounded-md border p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <Store
                        className="text-slate-muted mt-0.5 h-5 w-5"
                        aria-hidden
                      />
                      <div className="flex flex-col gap-0.5">
                        <span className="font-label text-label-md text-slate-ink">
                          148 St Georges Terrace, Perth WA 6000
                        </span>
                        <span className="font-body text-body-sm text-slate-muted tabular-nums">
                          3.4 km / 12 mins from {draft.location}
                        </span>
                      </div>
                    </div>
                    <span className="bg-warning-soft border-warning-border text-on-warning-soft font-label text-label-sm inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1">
                      <Clock
                        className="text-warm-amber h-3.5 w-3.5"
                        aria-hidden
                      />
                      Order before 10:30 AM tomorrow
                    </span>
                  </div>
                  <div className="border-border-subtle flex flex-wrap items-center justify-between gap-3 border-t pt-3">
                    <div className="flex items-center gap-2">
                      <Phone className="text-slate-muted h-5 w-5" aria-hidden />
                      <span className="font-label text-label-md text-slate-ink tabular-nums">
                        (08) 6142 8890
                      </span>
                    </div>
                    <a
                      href="#catering-portal"
                      className="border-border-strong bg-card-bg font-label text-label-sm text-slate-ink hover:bg-light-surface-container-low focus-visible:ring-forest-emerald inline-flex items-center gap-1.5 rounded border px-3.5 py-2 transition-colors focus-visible:ring-2 focus-visible:outline-none"
                    >
                      Direct Online Catering Portal
                      <ExternalLink
                        className="text-slate-muted h-4 w-4"
                        aria-hidden
                      />
                    </a>
                  </div>
                </div>
              </section>

              <section
                aria-labelledby="script-heading"
                className="flex flex-col gap-3"
              >
                <div className="flex items-center justify-between gap-3">
                  <h2
                    id="script-heading"
                    className="font-title text-title-md text-slate-ink"
                  >
                    3. Copy-Paste Order Script
                  </h2>
                  <button
                    type="button"
                    onClick={copyScript}
                    className="border-border-subtle bg-card-bg font-label text-label-sm text-slate-ink hover:bg-light-surface-container-low focus-visible:ring-forest-emerald inline-flex items-center gap-1.5 rounded border px-3 py-1.5 transition-colors focus-visible:ring-2 focus-visible:outline-none"
                  >
                    <Copy className="text-slate-muted h-4 w-4" aria-hidden />
                    {copied ? "Copied" : "Copy Order Text"}
                  </button>
                </div>
                <div className="bg-light-surface-container-low border-border-subtle rounded border p-4">
                  <pre className="font-body text-body-sm text-slate-ink leading-relaxed whitespace-pre-wrap">
                    {ORDER_SCRIPT}
                  </pre>
                </div>
              </section>

              <div className="bg-warning-soft border-warning-border flex items-start gap-2.5 rounded border p-3.5">
                <AlertTriangle
                  className="text-warm-amber mt-0.5 h-5 w-5 shrink-0"
                  aria-hidden
                />
                <p className="font-body text-body-sm text-on-warning-soft">
                  Confirm GF/Halal sealed labeling with the vendor before
                  finalizing payment.
                </p>
              </div>
            </div>

            <footer className="border-border-subtle bg-card-bg flex shrink-0 flex-col gap-2 border-t px-6 py-4">
              {exported && (
                <div className="bg-primary-soft border-forest-emerald text-on-primary-soft font-label text-label-sm rounded border px-3 py-2 text-center">
                  Plan summary copied to clipboard — ready to paste into Slack
                  or email.
                </div>
              )}
              <button
                type="button"
                onClick={exportPlan}
                className="bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-on-primary-soft focus-visible:ring-forest-emerald inline-flex w-full items-center justify-center gap-2 rounded px-5 py-3 transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
              >
                <Share className="h-5 w-5" aria-hidden />
                Export Plan & Share with Team
              </button>
            </footer>
          </aside>
        </div>
      </PlanningShell>
    </>
  );
}
