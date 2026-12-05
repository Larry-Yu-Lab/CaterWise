import { ArrowRight, Leaf } from "lucide-react";
import Head from "next/head";
import Link from "next/link";

export default function Home() {
  return (
    <>
      <Head>
        <title>CaterWise</title>
      </Head>
      <main className="bg-canvas-bg text-slate-ink flex min-h-screen flex-col">
        <div className="from-primary-soft via-canvas-bg to-canvas-bg relative flex flex-1 flex-col justify-center overflow-hidden bg-gradient-to-b px-6 py-16">
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-8">
            <div className="flex items-center gap-3">
              <span className="bg-light-primary text-light-on-primary inline-flex h-12 w-12 items-center justify-center rounded-md">
                <Leaf className="h-6 w-6" aria-hidden />
              </span>
              <h1 className="font-headline text-display-md text-slate-ink tracking-tight">
                CaterWise
              </h1>
            </div>
            <p className="font-body text-body-md text-slate-muted max-w-xl text-pretty sm:text-base">
              Plan event catering with hard constraints, AI vendor trade-offs,
              and a ready-to-send action plan — starting with Perth venues.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/plan"
                className="bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-on-primary-soft focus-visible:ring-forest-emerald inline-flex items-center gap-2 rounded px-5 py-3 transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
              >
                Start planning
                <ArrowRight className="h-5 w-5" aria-hidden />
              </Link>
              <Link
                href="/plan/compare"
                className="border-border-strong bg-card-bg font-label text-label-md text-slate-ink hover:bg-light-surface-container-low focus-visible:ring-forest-emerald inline-flex items-center rounded border px-4 py-3 transition-colors focus-visible:ring-2 focus-visible:outline-none"
              >
                Jump to vendor compare
              </Link>
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
