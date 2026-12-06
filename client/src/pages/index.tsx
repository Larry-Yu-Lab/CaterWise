import { ArrowRight } from "lucide-react";
import Head from "next/head";
import Link from "next/link";

import { CaterWiseLogo } from "@/components/brand/CaterWiseLogo";

const WORKFLOW_STEPS = [
  "Enter guest count, budget, venue, and dietary needs (or drop a brief or spreadsheet).",
  "Compare local options by cost, delivery time, and dietary fit.",
  "Copy the itemised order and vendor message.",
];

export default function Home() {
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

        <div className="flex flex-1 flex-col justify-center px-6 py-16">
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-8">
            <div className="flex flex-col gap-3">
              <h1 className="font-headline text-display-md text-slate-ink text-balance">
                Perth event catering, planned in three steps.
              </h1>
              <p className="font-body text-slate-muted max-w-xl text-base leading-relaxed text-pretty">
                Calculate pizza quantities, compare local Perth shops against
                your budget and dietary list, and copy a ready-to-send order.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/plan"
                className="bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-on-primary-soft focus-visible:ring-forest-emerald inline-flex items-center gap-2 rounded px-5 py-3 transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
              >
                Start a plan
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
              <Link
                href="/plan/compare"
                className="border-border-strong bg-card-bg font-label text-label-md text-slate-ink hover:bg-light-surface-container-low focus-visible:ring-forest-emerald inline-flex items-center rounded border px-4 py-3 transition-colors focus-visible:ring-2 focus-visible:outline-none"
              >
                Compare vendors
              </Link>
            </div>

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
