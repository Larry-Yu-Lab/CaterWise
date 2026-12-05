import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  Car,
  CheckCircle2,
  ClipboardCheck,
  Info,
  Lock,
  Sparkles,
  SplitSquareVertical,
  Truck,
} from "lucide-react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { useMemo, useState } from "react";

import { PlanningShell } from "@/components/planning/PlanningShell";
import { usePlanning } from "@/context/PlanningContext";
import {
  AUDIT_BREAKDOWN,
  FORK_OPTIONS,
  formatCurrency,
  VENDOR_LIST,
  type VendorOption,
} from "@/data/mock-plan";
import { cn } from "@/lib/utils";

type SortKey = "match" | "cost" | "eta";

function LogisticsIcon({
  icon,
  className,
}: {
  icon: NonNullable<VendorOption["logistics"]>[number]["icon"];
  className?: string;
}) {
  const props = { className, "aria-hidden": true as const };
  switch (icon) {
    case "truck":
      return <Truck {...props} />;
    case "car":
      return <Car {...props} />;
    case "verified":
      return <BadgeCheck {...props} />;
    case "split":
      return <SplitSquareVertical {...props} />;
  }
}

export default function VendorComparePage() {
  const router = useRouter();
  const { draft, submittedConstraints, updateDraft, constraintsSummary } =
    usePlanning();
  const constraints = submittedConstraints ?? draft;
  const [sortBy, setSortBy] = useState<SortKey>("match");

  const sortedVendors = useMemo(() => {
    return [...VENDOR_LIST].sort((a, b) => {
      if (sortBy === "match") return a.matchRank - b.matchRank;
      if (sortBy === "cost") return a.cost - b.cost;
      return a.etaMinutes - b.etaMinutes;
    });
  }, [sortBy]);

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
            </div>

            <div
              className="flex flex-wrap items-center gap-2"
              role="group"
              aria-label="Sort local vendors"
            >
              {(
                [
                  ["match", "Best Overall Match"],
                  ["cost", "Lowest Cost"],
                  ["eta", "Fastest Delivery"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={sortBy === key}
                  onClick={() => setSortBy(key)}
                  className={cn(
                    "font-label text-label-sm inline-flex items-center rounded-full px-3 py-1.5 transition-colors",
                    sortBy === key
                      ? "bg-primary-soft border-forest-emerald text-on-primary-soft border"
                      : "bg-card-bg border-border-subtle text-slate-muted hover:text-slate-ink hover:bg-light-surface-container-low border",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </section>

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
                Top two trade-off paths for{" "}
                {constraints.location || "your venue"}
              </span>
            </div>

            <div className="grid grid-cols-1 items-stretch gap-6 md:grid-cols-2">
              {FORK_OPTIONS.map((option) => {
                const isA = option.isForkOption === "A";
                return (
                  <article
                    key={option.id}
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
                            option.badgeTone === "primary"
                              ? "bg-primary-soft border-forest-emerald text-on-primary-soft"
                              : "bg-warning-soft border-warning-border text-on-warning-soft",
                          )}
                        >
                          {option.badgeTone === "primary" ? (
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
                          {option.badge}
                        </span>
                        <span className="font-label text-label-sm text-slate-muted">
                          Option {option.isForkOption}
                        </span>
                      </div>

                      <div className="flex items-baseline justify-between gap-4">
                        <div className="flex flex-col gap-0.5">
                          <h2 className="font-headline text-headline-md text-slate-ink">
                            {option.name}
                          </h2>
                          <p className="font-body text-body-sm text-slate-muted">
                            {option.subtitle}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="font-headline text-headline-lg text-slate-ink tabular-nums">
                            {formatCurrency(option.cost)}
                          </div>
                          <div className="font-label text-label-sm text-on-primary-soft tabular-nums">
                            {option.underBudgetLabel}
                          </div>
                        </div>
                      </div>

                      <div className="bg-canvas-bg border-border-subtle grid grid-cols-1 gap-3 rounded border p-3.5 sm:grid-cols-2">
                        {option.logistics?.map((row) => (
                          <div
                            key={row.text}
                            className="flex items-center gap-2"
                          >
                            <LogisticsIcon
                              icon={row.icon}
                              className={cn(
                                "h-5 w-5",
                                isA ? "text-forest-emerald" : "text-warm-amber",
                              )}
                            />
                            <span className="font-body text-body-sm text-slate-ink tabular-nums">
                              {row.text}
                            </span>
                          </div>
                        ))}
                      </div>

                      <ul className="flex flex-col gap-2">
                        {option.highlights?.map((item) => (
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
                    </div>

                    <footer className="border-border-subtle border-t pt-2">
                      <button
                        type="button"
                        onClick={() =>
                          selectVendor(
                            option.id,
                            `${option.name} (Option ${option.isForkOption})`,
                          )
                        }
                        className={cn(
                          "font-label text-label-lg focus-visible:ring-forest-emerald inline-flex w-full items-center justify-center gap-2 rounded px-5 py-2.5 transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none",
                          isA
                            ? "bg-light-primary text-light-on-primary hover:bg-on-primary-soft"
                            : "bg-card-bg border-border-strong text-slate-ink hover:bg-light-surface-container-low border",
                        )}
                      >
                        Select Option {option.isForkOption}
                        {isA && <ArrowRight className="h-4 w-4" aria-hidden />}
                      </button>
                    </footer>
                  </article>
                );
              })}
            </div>
          </section>

          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,70fr)_minmax(0,30fr)]">
            <section
              aria-labelledby="vendors-heading"
              className="flex flex-col gap-4"
            >
              <div className="flex items-baseline justify-between">
                <h2
                  id="vendors-heading"
                  className="font-headline text-headline-md text-slate-ink"
                >
                  All Qualifying Local Vendors
                </h2>
                <span className="font-body text-body-sm text-slate-muted tabular-nums">
                  {VENDOR_LIST.length} additional Perth caterers
                </span>
              </div>

              <div className="flex flex-col gap-3">
                {sortedVendors.map((vendor) => (
                  <article
                    key={vendor.id}
                    className="border-border-subtle bg-card-bg flex flex-col gap-3 rounded-md border p-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h3 className="font-title text-title-md text-slate-ink">
                          {vendor.name}
                        </h3>
                        <span className="border-border-subtle bg-light-surface-container-low font-label text-label-sm text-slate-muted rounded-full border px-2.5 py-0.5">
                          {vendor.cuisine}
                        </span>
                        <span
                          className={cn(
                            "font-label text-label-sm rounded-full px-2.5 py-0.5",
                            vendor.badgeTone === "primary"
                              ? "bg-primary-soft text-on-primary-soft"
                              : "bg-warning-soft text-on-warning-soft",
                          )}
                        >
                          {vendor.badge}
                        </span>
                      </div>
                      <div className="flex items-center gap-5">
                        <div className="text-right">
                          <div className="font-title text-title-md text-slate-ink tabular-nums">
                            {formatCurrency(vendor.cost)}
                          </div>
                          <div className="font-body text-body-sm text-slate-muted tabular-nums">
                            {vendor.etaMinutes} mins • {vendor.fulfillment}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => selectVendor(vendor.id, vendor.name)}
                          className="border-border-subtle bg-card-bg font-label text-label-md text-slate-ink hover:bg-light-surface-container-low hover:border-border-strong focus-visible:ring-forest-emerald rounded border px-3.5 py-2 transition-colors focus-visible:ring-2 focus-visible:outline-none"
                        >
                          Choose Vendor
                        </button>
                      </div>
                    </div>
                    <div className="border-border-subtle flex items-center gap-2 border-t pt-2">
                      <Info
                        className="text-warm-amber h-4 w-4 shrink-0"
                        aria-hidden
                      />
                      <p className="font-body text-body-sm text-slate-muted">
                        {vendor.note}
                      </p>
                    </div>
                  </article>
                ))}
              </div>
            </section>

            <aside className="lg:sticky lg:top-24">
              <article className="border-border-subtle bg-card-bg flex flex-col gap-5 rounded-md border p-6">
                <header className="border-border-subtle flex items-center gap-2.5 border-b pb-4">
                  <ClipboardCheck
                    className="text-forest-emerald h-6 w-6"
                    aria-hidden
                  />
                  <h2 className="font-headline text-headline-md text-slate-ink">
                    AI Dietary & Quantity Audit
                  </h2>
                </header>

                <div className="flex flex-col gap-2.5">
                  <span className="font-label text-label-sm text-slate-muted">
                    Calculated Item Breakdown (95 portions w/ buffer)
                  </span>
                  <ul className="bg-canvas-bg border-border-subtle flex flex-col gap-2 rounded border p-3.5">
                    {AUDIT_BREAKDOWN.map((row) => (
                      <li
                        key={row.label}
                        className="flex items-center justify-between"
                      >
                        <span className="font-body text-body-sm text-slate-ink inline-flex items-center gap-2">
                          <CheckCircle2
                            className="text-forest-emerald h-4 w-4"
                            aria-hidden
                          />
                          {row.label}
                        </span>
                        <span className="font-label text-label-sm text-slate-ink tabular-nums">
                          {row.count}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div
                  className="bg-warning-soft border-warning-border flex items-start gap-2.5 rounded border p-3.5"
                  role="note"
                >
                  <AlertTriangle
                    className="text-warm-amber mt-0.5 h-5 w-5 shrink-0"
                    aria-hidden
                  />
                  <p className="font-body text-body-sm text-on-warning-soft text-pretty">
                    Reminder: 6 guests require celiac-safe prep. Avoid buffet
                    trays to prevent cross-contamination.
                  </p>
                </div>

                <div className="border-border-subtle flex flex-col gap-1.5 border-t pt-2">
                  <span className="font-label text-label-sm text-slate-ink">
                    AI Summary Opinion
                  </span>
                  <p className="font-body text-body-sm text-slate-muted text-pretty">
                    Option A edges out Option B for a 10-hour hackathon: Swan
                    River Kitchen delivers sealed celiac-safe and halal boxes in
                    a single 12-minute drop, saving your organizers a 56-minute
                    round-trip pickup run right before judging.
                  </p>
                </div>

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
