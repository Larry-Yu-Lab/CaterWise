import { ArrowRight, CheckCircle2, Leaf } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { useAiSettings } from "@/context/AiSettingsContext";
import { cn } from "@/lib/utils";

export type PlanningStep = 1 | 2 | 3;

const STEPS: { step: PlanningStep; label: string; href: string }[] = [
  { step: 1, label: "1. Event Constraints", href: "/plan" },
  { step: 2, label: "2. Compare Trade-offs", href: "/plan/compare" },
  { step: 3, label: "3. Vendor Action Plan", href: "/plan/action" },
];

type PlanningShellProps = {
  step: PlanningStep;
  children: ReactNode;
};

export function PlanningShell({ step, children }: PlanningShellProps) {
  const { connected } = useAiSettings();

  return (
    <div className="bg-canvas-bg flex min-h-screen flex-col">
      <header className="border-border-subtle bg-card-bg sticky top-0 z-20 border-b">
        <div className="mx-auto grid h-16 max-w-[1280px] grid-cols-[1fr_auto_1fr] items-center gap-4 px-4 sm:px-8">
          <Link
            href="/"
            className="focus-visible:ring-forest-emerald inline-flex items-center gap-2.5 justify-self-start rounded focus-visible:ring-2 focus-visible:outline-none"
          >
            <span className="bg-light-primary text-light-on-primary inline-flex h-8 w-8 items-center justify-center rounded">
              <Leaf className="h-4 w-4" aria-hidden />
            </span>
            <span className="font-headline text-headline-md text-slate-ink tracking-tight">
              CaterWise
            </span>
          </Link>

          <nav
            aria-label="Planning progress"
            className="hidden items-center gap-2 md:flex lg:gap-3"
          >
            {STEPS.map((item, index) => {
              const done = item.step < step;
              const active = item.step === step;
              return (
                <div
                  key={item.step}
                  className="flex items-center gap-2 lg:gap-3"
                >
                  {index > 0 && (
                    <ArrowRight
                      className="text-slate-muted h-4 w-4 shrink-0"
                      aria-hidden
                    />
                  )}
                  {done ? (
                    <Link
                      href={item.href}
                      className="hover:bg-light-surface-container-low inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 transition-colors"
                    >
                      <CheckCircle2
                        className="text-forest-emerald h-4 w-4"
                        aria-hidden
                      />
                      <span className="font-label text-label-md text-slate-muted">
                        {item.label}
                      </span>
                    </Link>
                  ) : (
                    <div
                      className={cn(
                        "inline-flex items-center gap-2 rounded-full px-2.5 py-1.5",
                        active &&
                          "bg-primary-soft border-forest-emerald border px-3",
                      )}
                    >
                      {active && (
                        <span
                          className="bg-forest-emerald h-2 w-2 rounded-full"
                          aria-hidden
                        />
                      )}
                      <span
                        className={cn(
                          "font-label text-label-md",
                          active ? "text-on-primary-soft" : "text-slate-muted",
                        )}
                      >
                        {item.label}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 justify-self-end sm:gap-3">
            {connected ? (
              <Link
                href="/settings/ai"
                className="bg-primary-soft border-forest-emerald text-on-primary-soft font-label text-label-md focus-visible:ring-forest-emerald inline-flex items-center gap-2 rounded-full border px-3 py-1.5 transition-colors focus-visible:ring-2 focus-visible:outline-none"
              >
                <span
                  className="bg-forest-emerald h-2 w-2 rounded-full"
                  aria-hidden
                />
                AI connected
              </Link>
            ) : (
              <Link
                href="/settings/ai"
                className="bg-primary-soft border-forest-emerald text-on-primary-soft font-label text-label-md hover:bg-card-bg focus-visible:ring-forest-emerald inline-flex items-center gap-2 rounded-full border px-3 py-1.5 transition-colors focus-visible:ring-2 focus-visible:outline-none"
              >
                <span
                  className="bg-forest-emerald h-2 w-2 rounded-full"
                  aria-hidden
                />
                Built-in Engine · Setup AI
              </Link>
            )}
          </div>
        </div>
      </header>

      {children}
    </div>
  );
}
