import { ArrowRight, Check } from "lucide-react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";

import { CaterWiseLogo } from "@/components/brand/CaterWiseLogo";
import { usePlanning } from "@/context/PlanningContext";
import { FOOD_OPTIONS, type FoodOptionId } from "@/lib/engine/vendors";
import { cn } from "@/lib/utils";

const WORKFLOW_STEPS = [
  "Pick food options, guest count, budget, venue, and dietary needs (or drop a brief or spreadsheet).",
  "Compare local Perth caterers by cost, delivery time, and dietary fit.",
  "Copy the itemised order and vendor message.",
];

function nextFoodSelection(
  current: string[],
  clickedId: FoodOptionId,
): string[] {
  if (clickedId === "any") {
    return current.includes("any") ? [] : ["any"];
  }
  const withoutAny = current.filter((id) => id !== "any");
  return withoutAny.includes(clickedId)
    ? withoutAny.filter((id) => id !== clickedId)
    : [...withoutAny, clickedId];
}

export default function Home() {
  const router = useRouter();
  const { draft, updateDraft } = usePlanning();

  function onToggleFood(id: FoodOptionId) {
    updateDraft({ foodTypes: nextFoodSelection(draft.foodTypes, id) });
  }

  return (
    <>
      <Head>
        <title>CaterWise</title>
      </Head>
      <main className="bg-canvas-bg text-slate-ink flex min-h-screen flex-col">
        <header className="border-border-subtle bg-card-bg border-b">
          <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-6">
            <CaterWiseLogo variant="wordmark" size="sm" priority />
            <Link
              href="/settings/ai"
              className="font-label text-label-sm text-slate-muted hover:text-slate-ink transition-colors"
            >
              AI settings
            </Link>
          </div>
        </header>

        <div className="flex flex-1 flex-col justify-center px-6 py-12">
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-8">
            <div className="flex flex-col gap-3">
              <h1 className="font-headline text-display-md text-slate-ink text-balance">
                Event catering in Perth.
              </h1>
              <p className="font-body text-slate-muted max-w-xl text-base leading-relaxed text-pretty">
                Pick what kind of food you want, add your budget and dietary
                needs, and compare local Perth caterers.
              </p>
            </div>

            <section
              aria-labelledby="start-food-heading"
              className="border-border-subtle bg-card-bg flex flex-col gap-4 rounded-md border p-5 sm:p-6"
            >
              <div className="flex flex-col gap-1">
                <h2
                  id="start-food-heading"
                  className="font-title text-title-md text-slate-ink"
                >
                  What kind of food are you after?
                </h2>
                <p className="font-body text-body-sm text-slate-muted">
                  Choose one or more categories, or enter specific dishes below.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {FOOD_OPTIONS.map((option) => {
                  const selected = draft.foodTypes.includes(option.id);
                  return (
                    <button
                      key={option.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => onToggleFood(option.id)}
                      className={cn(
                        "font-label text-label-md focus-visible:ring-forest-emerald inline-flex items-center gap-1.5 rounded border px-3.5 py-2 transition-colors focus-visible:ring-2 focus-visible:outline-none",
                        selected
                          ? "bg-primary-soft border-forest-emerald text-on-primary-soft"
                          : "bg-card-bg border-border-subtle text-slate-ink hover:bg-light-surface-container-low",
                      )}
                    >
                      {selected && (
                        <Check
                          className="text-forest-emerald h-3.5 w-3.5"
                          aria-hidden
                        />
                      )}
                      <span>{option.label}</span>
                    </button>
                  );
                })}
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-sm text-slate-muted">
                  Specific dishes or food notes (optional)
                </span>
                <input
                  type="text"
                  value={draft.foodNotes}
                  onChange={(e) => updateDraft({ foodNotes: e.target.value })}
                  placeholder="e.g. sushi platters, banh mi, Indian curries, morning tea"
                  className="border-border-subtle bg-card-bg font-body text-body-md text-slate-ink placeholder:text-slate-muted focus:border-forest-emerald focus:ring-forest-emerald rounded border px-3.5 py-2.5 focus:ring-1 focus:outline-none"
                />
              </label>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => void router.push("/plan")}
                  className="bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-on-primary-soft focus-visible:ring-forest-emerald inline-flex items-center gap-2 rounded px-5 py-2.5 transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
                >
                  Continue to event details
                  <ArrowRight className="h-4 w-4" aria-hidden />
                </button>
                <Link
                  href="/plan/compare"
                  className="border-border-strong bg-card-bg font-label text-label-md text-slate-ink hover:bg-light-surface-container-low focus-visible:ring-forest-emerald inline-flex items-center rounded border px-4 py-2.5 transition-colors focus-visible:ring-2 focus-visible:outline-none"
                >
                  Compare vendors
                </Link>
              </div>
            </section>

            <ol className="divide-border-subtle border-border-subtle divide-y border-t pt-2">
              {WORKFLOW_STEPS.map((text, index) => (
                <li
                  key={text}
                  className="font-body text-body-md text-slate-muted flex items-baseline gap-3 py-3"
                >
                  <span className="font-label text-label-sm text-slate-ink tabular-nums">
                    {index + 1}.
                  </span>
                  <span>{text}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </main>
    </>
  );
}
