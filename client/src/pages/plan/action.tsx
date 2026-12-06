import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Phone,
  Share,
  Store,
  X,
} from "lucide-react";
import Head from "next/head";
import Link from "next/link";
import { useMemo, useState } from "react";

import { CaterWiseLogo } from "@/components/brand/CaterWiseLogo";
import { PlanningShell } from "@/components/planning/PlanningShell";
import { usePlanning } from "@/context/PlanningContext";
import { formatCurrency } from "@/data/mock-plan";
import {
  buildOrderBreakdown,
  buildOrderScript,
  buildTeamExportText,
  checkAllergyWarning,
} from "@/lib/engine/planner";
import { cn } from "@/lib/utils";

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to execCommand below
  }
  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export default function VendorActionPlanPage() {
  const {
    draft,
    submittedConstraints,
    updateDraft,
    constraintsSummary,
    aiAgentReply,
  } = usePlanning();
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [copied, setCopied] = useState(false);
  const [exported, setExported] = useState(false);

  const constraints = submittedConstraints ?? draft;

  const forkOptions = useMemo(
    () => aiAgentReply?.pizzerias ?? [],
    [aiAgentReply],
  );
  const allVendors = useMemo(
    () => [...forkOptions, ...(aiAgentReply?.otherVendors ?? [])],
    [forkOptions, aiAgentReply],
  );

  const selected = useMemo(() => {
    if (allVendors.length === 0) return null;
    return (
      allVendors.find((v) => v.id === draft.selectedVendorId) ?? allVendors[0]
    );
  }, [allVendors, draft.selectedVendorId]);

  const breakdown = useMemo(() => {
    if (!selected) return null;
    return buildOrderBreakdown(
      selected,
      constraints,
      aiAgentReply?.pizzaCount ?? null,
    );
  }, [selected, constraints, aiAgentReply?.pizzaCount]);

  const orderScript = useMemo(() => {
    if (!selected || !breakdown) return "";
    return buildOrderScript(selected, constraints, breakdown.lines);
  }, [selected, breakdown, constraints]);

  const teamExportText = useMemo(() => {
    if (!selected || !breakdown) return "";
    return buildTeamExportText(
      selected,
      constraints,
      breakdown.lines,
      breakdown.totalCost,
      orderScript,
    );
  }, [selected, breakdown, constraints, orderScript]);

  const allergyNotice = useMemo(
    () => aiAgentReply?.allergyWarning ?? checkAllergyWarning(constraints),
    [aiAgentReply?.allergyWarning, constraints],
  );

  async function copyScript() {
    if (!orderScript) return;
    await copyToClipboard(orderScript);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  async function exportPlan() {
    if (!teamExportText) return;
    await copyToClipboard(teamExportText);
    setExported(true);
    window.setTimeout(() => setExported(false), 3000);
  }

  function downloadPlan() {
    if (!teamExportText) return;
    const blob = new Blob([teamExportText], {
      type: "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "caterwise-plan.txt";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  if (!selected || !breakdown) {
    return (
      <>
        <Head>
          <title>Vendor Action Plan — CaterWise</title>
        </Head>
        <PlanningShell step={3}>
          <main className="mx-auto flex w-full max-w-[1280px] flex-1 flex-col gap-6 px-4 py-8 sm:px-8">
            <section className="border-border-subtle bg-card-bg flex flex-col gap-3 rounded-md border p-6">
              <h1 className="font-headline text-headline-md text-slate-ink">
                No vendor selected yet
              </h1>
              <p className="font-body text-body-md text-slate-muted">
                Complete Step 1 (Event Constraints) and choose a vendor on Step
                2 to generate your finalized order breakdown and copy-paste
                script.
              </p>
              <div className="flex flex-wrap gap-3 pt-1">
                <Link
                  href="/plan"
                  className="bg-light-primary text-light-on-primary font-label text-label-md hover:bg-on-primary-soft inline-flex items-center rounded px-4 py-2 transition-colors"
                >
                  Go to Event Constraints
                </Link>
                <Link
                  href="/plan/compare"
                  className="border-border-strong bg-card-bg font-label text-label-md text-slate-ink hover:bg-light-surface-container-low inline-flex items-center rounded border px-4 py-2 transition-colors"
                >
                  Back to Compare
                </Link>
              </div>
            </section>
          </main>
        </PlanningShell>
      </>
    );
  }

  const totalCost = breakdown.totalCost;
  const budgetDelta = constraints.budget - totalCost;
  const mapsFallbackUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${selected.name} ${selected.address || constraints.location}`,
  )}`;
  const vendorPortalUrl = selected.link || mapsFallbackUrl;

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
                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  className="bg-primary-soft border-forest-emerald text-on-primary-soft font-label text-label-sm rounded-full border px-3 py-1.5"
                >
                  Open Finalized Plan Drawer
                </button>
              </div>
            </section>

            <section className="flex flex-col gap-3">
              <h2 className="font-headline text-headline-lg text-slate-ink">
                AI Fork in the Road
              </h2>
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                {forkOptions.map((option, idx) => {
                  const isA = idx === 0;
                  const optionLetter = isA ? "A" : "B";
                  const cost = option.estimatedCostAud ?? 0;
                  const diff = constraints.budget - cost;
                  const isCurrent = option.id === selected.id;
                  return (
                    <article
                      key={option.id}
                      className={cn(
                        "bg-card-bg flex flex-col justify-between gap-4 rounded-md border p-6",
                        isCurrent
                          ? "border-forest-emerald"
                          : "border-border-subtle",
                      )}
                    >
                      <div className="flex flex-col gap-3">
                        <div className="flex items-center justify-between">
                          <span
                            className={cn(
                              "font-label text-label-sm rounded-full border px-3 py-1",
                              isA
                                ? "bg-primary-soft border-forest-emerald text-on-primary-soft"
                                : "bg-warning-soft border-warning-border text-on-warning-soft",
                            )}
                          >
                            {isA
                              ? "AI Top Pick — Best Match"
                              : "Alternative Trade-off"}
                          </span>
                          <span className="font-label text-label-sm text-slate-muted">
                            Option {optionLetter}
                          </span>
                        </div>
                        <div className="flex items-baseline justify-between gap-4">
                          <div>
                            <h3 className="font-headline text-headline-md text-slate-ink">
                              {option.name}
                            </h3>
                            <p className="font-body text-body-sm text-slate-muted">
                              {option.address}
                            </p>
                          </div>
                          <div className="text-right">
                            <div className="font-headline text-headline-lg text-slate-ink tabular-nums">
                              {formatCurrency(cost)}
                            </div>
                            {constraints.budget > 0 && (
                              <div
                                className={cn(
                                  "font-label text-label-sm tabular-nums",
                                  diff >= 0
                                    ? "text-on-primary-soft"
                                    : "text-on-warning-soft",
                                )}
                              >
                                {diff >= 0
                                  ? `${formatCurrency(diff)} under budget`
                                  : `${formatCurrency(Math.abs(diff))} over budget`}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          updateDraft({
                            selectedVendorId: option.id,
                            selectedVendorLabel: `${option.name} (Option ${optionLetter})`,
                          });
                          setDrawerOpen(true);
                        }}
                        className={cn(
                          "font-label text-label-lg w-full rounded py-2.5",
                          isCurrent
                            ? "bg-light-primary text-light-on-primary"
                            : "bg-card-bg border-border-strong text-slate-ink border",
                        )}
                      >
                        {isCurrent
                          ? `Viewing Option ${optionLetter}`
                          : `Select Option ${optionLetter}`}
                      </button>
                    </article>
                  );
                })}
              </div>
            </section>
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
              <div className="flex items-start gap-3">
                <CaterWiseLogo
                  variant="mark"
                  size="sm"
                  className="mt-0.5 shrink-0"
                />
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
                      ${totalCost.toFixed(2)}
                    </span>
                    {constraints.budget > 0 && (
                      <span
                        className={cn(
                          "font-label text-label-sm rounded-full px-2 py-0.5 tabular-nums",
                          budgetDelta >= 0
                            ? "bg-primary-soft text-on-primary-soft"
                            : "bg-warning-soft text-on-warning-soft",
                        )}
                      >
                        {budgetDelta >= 0
                          ? `$${budgetDelta.toFixed(0)} under budget`
                          : `$${Math.abs(budgetDelta).toFixed(0)} over budget`}
                      </span>
                    )}
                  </div>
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
                    {breakdown.totalPizzas} pizzas ({breakdown.totalSlices}{" "}
                    slices)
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
                          Item &amp; Quantity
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
                      {breakdown.lines.map((line) => (
                        <tr key={line.label}>
                          <td
                            className={cn(
                              "font-body text-body-sm px-4 py-3 tabular-nums",
                              line.muted
                                ? "text-slate-muted"
                                : "text-slate-ink",
                            )}
                          >
                            {line.muted
                              ? line.label
                              : `${line.quantity}x ${line.label}`}
                          </td>
                          <td className="font-body text-body-sm text-slate-muted px-3 py-3 text-right tabular-nums">
                            {line.muted || line.unitPriceAud == null
                              ? "—"
                              : `$${line.unitPriceAud.toFixed(2)}`}
                          </td>
                          <td className="font-label text-label-sm text-slate-ink px-4 py-3 text-right tabular-nums">
                            ${line.totalAud.toFixed(2)}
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
                          ${totalCost.toFixed(2)}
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
                  2. Where &amp; How to Buy
                </h2>
                <div className="bg-canvas-bg border-border-subtle flex flex-col gap-3.5 rounded-md border p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <Store
                        className="text-slate-muted mt-0.5 h-5 w-5 shrink-0"
                        aria-hidden
                      />
                      <div className="flex flex-col gap-0.5">
                        <span className="font-label text-label-md text-slate-ink">
                          {selected.address || "Address via vendor link"}
                        </span>
                        <span className="font-body text-body-sm text-slate-muted tabular-nums">
                          {selected.distanceKm != null
                            ? `${selected.distanceKm} km`
                            : "Local delivery"}{" "}
                          {selected.etaMinutes != null
                            ? `/ ~${selected.etaMinutes} mins`
                            : ""}{" "}
                          from {constraints.location || "venue"}
                        </span>
                      </div>
                    </div>
                    <span className="bg-warning-soft border-warning-border text-on-warning-soft font-label text-label-sm inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1">
                      <Clock
                        className="text-warm-amber h-3.5 w-3.5"
                        aria-hidden
                      />
                      {selected.cutoffNote || "Order at least 3 hours ahead"}
                    </span>
                  </div>
                  <div className="border-border-subtle flex flex-wrap items-center justify-between gap-3 border-t pt-3">
                    {selected.phone ? (
                      <div className="flex items-center gap-2">
                        <Phone
                          className="text-slate-muted h-5 w-5"
                          aria-hidden
                        />
                        <span className="font-label text-label-md text-slate-ink tabular-nums">
                          {selected.phone}
                        </span>
                      </div>
                    ) : (
                      <span className="font-body text-body-sm text-slate-muted">
                        Confirm delivery &amp; menu online
                      </span>
                    )}
                    <a
                      href={vendorPortalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="border-border-strong bg-card-bg font-label text-label-sm text-slate-ink hover:bg-light-surface-container-low focus-visible:ring-forest-emerald inline-flex items-center gap-1.5 rounded border px-3.5 py-2 transition-colors focus-visible:ring-2 focus-visible:outline-none"
                    >
                      Open Vendor Link / Map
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
                    onClick={() => void copyScript()}
                    className="border-border-subtle bg-card-bg font-label text-label-sm text-slate-ink hover:bg-light-surface-container-low focus-visible:ring-forest-emerald inline-flex items-center gap-1.5 rounded border px-3 py-1.5 transition-colors focus-visible:ring-2 focus-visible:outline-none"
                  >
                    <Copy className="text-slate-muted h-4 w-4" aria-hidden />
                    {copied ? "Copied" : "Copy Order Text"}
                  </button>
                </div>
                <div className="bg-light-surface-container-low border-border-subtle rounded border p-4">
                  <pre className="font-body text-body-sm text-slate-ink leading-relaxed whitespace-pre-wrap">
                    {orderScript}
                  </pre>
                </div>
              </section>

              {(allergyNotice ||
                (selected.warnings && selected.warnings.length > 0)) && (
                <div className="bg-warning-soft border-warning-border flex items-start gap-2.5 rounded border p-3.5">
                  <AlertTriangle
                    className="text-warm-amber mt-0.5 h-5 w-5 shrink-0"
                    aria-hidden
                  />
                  <p className="font-body text-body-sm text-on-warning-soft">
                    {selected.warnings?.[0] || allergyNotice}
                  </p>
                </div>
              )}
            </div>

            <footer className="border-border-subtle bg-card-bg flex shrink-0 flex-col gap-2 border-t px-6 py-4">
              {exported && (
                <div className="bg-primary-soft border-forest-emerald text-on-primary-soft font-label text-label-sm rounded border px-3 py-2 text-center">
                  Plan summary copied to clipboard — ready to paste into Slack
                  or email.
                </div>
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void exportPlan()}
                  className="bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-on-primary-soft focus-visible:ring-forest-emerald inline-flex flex-1 items-center justify-center gap-2 rounded px-5 py-3 transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
                >
                  <Share className="h-5 w-5" aria-hidden />
                  Export Plan &amp; Share with Team
                </button>
                <button
                  type="button"
                  onClick={downloadPlan}
                  aria-label="Download plan as text file"
                  className="border-border-strong bg-card-bg text-slate-ink hover:bg-light-surface-container-low font-label text-label-md focus-visible:ring-forest-emerald inline-flex items-center justify-center gap-1.5 rounded border px-4 py-3 transition-colors focus-visible:ring-2 focus-visible:outline-none"
                >
                  <Download className="h-4 w-4" aria-hidden />
                  .txt
                </button>
              </div>
            </footer>
          </aside>
        </div>
      </PlanningShell>
    </>
  );
}
