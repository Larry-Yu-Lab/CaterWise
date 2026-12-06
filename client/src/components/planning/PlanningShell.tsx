import { Check } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { CaterWiseLogo } from "@/components/brand/CaterWiseLogo";
import { useAiSettings } from "@/context/AiSettingsContext";
import { cn } from "@/lib/utils";

export type PlanningStep = 1 | 2 | 3;

const STEPS: { step: PlanningStep; label: string; href: string }[] = [
  { step: 1, label: "1. Event details", href: "/plan" },
  { step: 2, label: "2. Compare vendors", href: "/plan/compare" },
  { step: 3, label: "3. Order plan", href: "/plan/action" },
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
            aria-label="CaterWise home"
            className="focus-visible:ring-forest-emerald inline-flex items-center justify-self-start rounded py-1 focus-visible:ring-2 focus-visible:outline-none"
          >
            <CaterWiseLogo
              variant="wordmark"
              size="sm"
              priority
              className="h-8 w-auto sm:h-9"
            />
          </Link>

          <nav
            aria-label="Planning progress"
            className="hidden items-center gap-1.5 md:flex lg:gap-2"
          >
            {STEPS.map((item, index) => {
              const done = item.step < step;
              const active = item.step === step;
              return (
                <div
                  key={item.step}
                  className="flex items-center gap-1.5 lg:gap-2"
                >
                  {index > 0 && (
                    <span className="text-border-strong px-1" aria-hidden>
                      /
                    </span>
                  )}
                  {done ? (
                    <Link
                      href={item.href}
                      className="hover:bg-light-surface-container-low inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 transition-colors"
                    >
                      <Check
                        className="text-forest-emerald h-3.5 w-3.5"
                        aria-hidden
                      />
                      <span className="font-label text-label-md text-slate-muted hover:text-slate-ink">
                        {item.label}
                      </span>
                    </Link>
                  ) : (
                    <span
                      aria-current={active ? "step" : undefined}
                      className={cn(
                        "font-label text-label-md inline-flex items-center rounded px-2.5 py-1.5",
                        active
                          ? "bg-light-surface-container-low text-slate-ink font-semibold"
                          : "text-slate-muted",
                      )}
                    >
                      {item.label}
                    </span>
                  )}
                </div>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 justify-self-end sm:gap-3">
            <Link
              href="/settings/ai"
              className={cn(
                "font-label text-label-sm focus-visible:ring-forest-emerald inline-flex items-center gap-2 rounded border px-3 py-1.5 transition-colors focus-visible:ring-2 focus-visible:outline-none",
                connected
                  ? "bg-primary-soft border-forest-emerald/40 text-on-primary-soft"
                  : "border-border-subtle bg-card-bg text-slate-muted hover:text-slate-ink hover:bg-light-surface-container-low",
              )}
            >
              {connected && (
                <span
                  className="bg-forest-emerald h-2 w-2 rounded-full"
                  aria-hidden
                />
              )}
              {connected ? "AI connected" : "AI settings"}
            </Link>
          </div>
        </div>
      </header>

      {children}
    </div>
  );
}
