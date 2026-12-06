import {
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  Server,
  Sparkles,
} from "lucide-react";
import Head from "next/head";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { CaterWiseLogo } from "@/components/brand/CaterWiseLogo";
import {
  type AiProviderId,
  type AiSettings,
  apiKeyPlaceholder,
  defaultBaseUrl,
  defaultModel,
  isAiConfigured,
  useAiSettings,
} from "@/context/AiSettingsContext";
import { cn } from "@/lib/utils";

const LOCAL_PROVIDERS: { id: AiProviderId; label: string; hint: string }[] = [
  {
    id: "ollama",
    label: "Ollama",
    hint: "Local models via Ollama (default http://127.0.0.1:11434)",
  },
  {
    id: "openai-compatible",
    label: "Local OpenAI-compatible",
    hint: "vLLM, LM Studio, llama.cpp server, etc.",
  },
];

const REMOTE_PROVIDERS: { id: AiProviderId; label: string; hint: string }[] = [
  {
    id: "openai",
    label: "OpenAI",
    hint: "Official OpenAI API",
  },
  {
    id: "anthropic",
    label: "Anthropic",
    hint: "Claude API",
  },
  {
    id: "gemini",
    label: "Google Gemini",
    hint: "Gemini API (Google AI Studio / Generative Language)",
  },
  {
    id: "openai-compatible",
    label: "Custom OpenAI-compatible",
    hint: "Azure OpenAI, Together, Groq, Fireworks, etc.",
  },
];

const MODEL_HINTS: Record<AiProviderId, string> = {
  ollama: "e.g. llama3.2, mistral, qwen2.5",
  openai: "e.g. gpt-4o-mini, gpt-4o, o3-mini",
  anthropic: "e.g. claude-3-5-haiku-latest, claude-sonnet-4-5",
  gemini: "e.g. gemini-2.0-flash, gemini-1.5-pro",
  "openai-compatible": "Model id your endpoint expects",
};

export default function AiSetupPage() {
  const {
    settings,
    connected,
    fromEnv,
    verifying,
    applyAndVerify,
    resetToEnv,
  } = useAiSettings();
  const [form, setForm] = useState<AiSettings>(settings);
  const [appliedBanner, setAppliedBanner] = useState(false);
  const [successDetail, setSuccessDetail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  function patch(partial: Partial<AiSettings>) {
    setError(null);
    setForm((prev) => {
      const next = { ...prev, ...partial };

      if (partial.deployment === "local") {
        next.provider = partial.provider ?? "ollama";
        next.baseUrl = "";
        next.model = "";
        next.apiKey = "";
      } else if (partial.deployment === "remote") {
        next.provider = partial.provider ?? "openai";
        next.baseUrl = "";
        next.model = "";
      } else if (partial.provider) {
        // Keep typed values only if user already entered them; otherwise empty + placeholder examples.
        next.baseUrl = "";
        next.model = "";
      }

      return next;
    });
  }

  const formReady = useMemo(() => isAiConfigured(form), [form]);

  function missingFields(): string[] {
    const missing: string[] = [];
    if (!form.model.trim()) missing.push("Model");
    if (form.deployment === "local") {
      if (!form.baseUrl.trim()) missing.push("Base URL");
    } else {
      if (!form.apiKey.trim()) missing.push("API key");
      if (form.provider === "openai-compatible" && !form.baseUrl.trim()) {
        missing.push("Base URL");
      } else if (
        !form.baseUrl.trim() &&
        !defaultBaseUrl("remote", form.provider)
      ) {
        missing.push("Base URL");
      }
    }
    return missing;
  }

  async function onApply() {
    const missing = missingFields();
    if (missing.length > 0) {
      setError(`Fill required fields: ${missing.join(", ")}`);
      return;
    }
    const toApply: AiSettings = {
      ...form,
      baseUrl:
        form.baseUrl.trim() || defaultBaseUrl(form.deployment, form.provider),
    };
    setForm(toApply);
    setError(null);
    setSuccessDetail(null);
    const result = await applyAndVerify(toApply);
    if (!result.ok) {
      setError(result.error);
      setAppliedBanner(false);
      return;
    }
    setSuccessDetail(result.detail);
    setAppliedBanner(true);
    window.setTimeout(() => setAppliedBanner(false), 3500);
  }

  const providers =
    form.deployment === "local" ? LOCAL_PROVIDERS : REMOTE_PROVIDERS;

  return (
    <>
      <Head>
        <title>Setup AI — CaterWise</title>
      </Head>
      <main className="bg-canvas-bg text-slate-ink min-h-screen">
        <div className="border-border-subtle bg-card-bg border-b">
          <div className="mx-auto flex h-16 max-w-[800px] items-center justify-between px-4 sm:px-8">
            <div className="flex items-center gap-4">
              <Link
                href="/"
                aria-label="CaterWise home"
                className="focus-visible:ring-forest-emerald inline-flex items-center rounded focus-visible:ring-2 focus-visible:outline-none"
              >
                <CaterWiseLogo variant="wordmark" size="xs" />
              </Link>
              <span className="bg-border-subtle h-5 w-px" aria-hidden="true" />
              <Link
                href="/plan"
                className="font-label text-label-md text-slate-muted hover:text-slate-ink inline-flex items-center gap-2"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden />
                Back to planning
              </Link>
            </div>
            <span
              className={cn(
                "font-label text-label-sm inline-flex items-center gap-2 rounded-full border px-3 py-1.5",
                connected
                  ? "bg-primary-soft border-forest-emerald text-on-primary-soft"
                  : "bg-error-soft border-error/30 text-on-error-soft",
              )}
            >
              <span
                className={cn(
                  "h-2 w-2 rounded-full",
                  connected ? "bg-forest-emerald" : "bg-error",
                )}
                aria-hidden
              />
              {connected ? "AI connected" : "AI not configured"}
            </span>
          </div>
        </div>

        <div className="mx-auto flex max-w-[800px] flex-col gap-6 px-4 py-10 sm:px-8">
          <header className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="text-forest-emerald h-5 w-5" aria-hidden />
              <h1 className="font-headline text-headline-lg text-slate-ink">
                Setup AI Provider
              </h1>
            </div>
            <p className="font-body text-body-md text-slate-muted text-pretty">
              Prefer <code className="font-mono text-xs">AI_NAME</code> +{" "}
              <code className="font-mono text-xs">AI_API_KEY</code> in{" "}
              <code className="font-mono text-xs">client/.env</code> (restart
              Next after changes). Prefill is not enough —{" "}
              <strong className="font-label text-slate-ink">
                AI connected
              </strong>{" "}
              turns green only after a live provider check succeeds. Defaults
              (e.g. local Ollama) fail that check if nothing is running.
            </p>
            {fromEnv && (
              <p className="font-label text-label-sm text-on-primary-soft bg-primary-soft border-forest-emerald inline-flex w-fit items-center gap-2 rounded border px-3 py-1.5">
                <CheckCircle2 className="h-4 w-4" aria-hidden />
                Loaded from .env
              </p>
            )}
          </header>

          {appliedBanner && (
            <div className="bg-primary-soft border-forest-emerald text-on-primary-soft font-label text-label-sm flex items-center gap-2 rounded border px-3 py-2">
              <CheckCircle2
                className="text-forest-emerald h-4 w-4"
                aria-hidden
              />
              {successDetail ?? "Provider reachable."} Session only — not saved
              to disk.
            </div>
          )}

          {error && (
            <div className="bg-error-soft border-error/30 text-on-error-soft font-label text-label-sm rounded border px-3 py-2">
              {error}
            </div>
          )}

          <section className="border-border-subtle bg-card-bg flex flex-col gap-4 rounded-md border p-6">
            <h2 className="font-title text-title-md text-slate-ink">
              Deployment
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {(
                [
                  {
                    id: "local" as const,
                    title: "Local",
                    desc: "Run models on your machine — no cloud API key required.",
                    icon: Server,
                  },
                  {
                    id: "remote" as const,
                    title: "Remote / cloud",
                    desc: "Use OpenAI, Anthropic, Gemini, or a hosted OpenAI-compatible API.",
                    icon: KeyRound,
                  },
                ] as const
              ).map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => patch({ deployment: option.id })}
                  className={cn(
                    "flex flex-col gap-2 rounded-md border p-4 text-left transition-colors",
                    form.deployment === option.id
                      ? "border-forest-emerald bg-primary-soft"
                      : "border-border-subtle hover:bg-light-surface-container-low",
                  )}
                >
                  <div className="flex items-center gap-2">
                    <option.icon
                      className={cn(
                        "h-4 w-4",
                        form.deployment === option.id
                          ? "text-forest-emerald"
                          : "text-slate-muted",
                      )}
                      aria-hidden
                    />
                    <span className="font-label text-label-md text-slate-ink">
                      {option.title}
                    </span>
                  </div>
                  <span className="font-body text-body-sm text-slate-muted">
                    {option.desc}
                  </span>
                </button>
              ))}
            </div>
          </section>

          <section className="border-border-subtle bg-card-bg flex flex-col gap-4 rounded-md border p-6">
            <h2 className="font-title text-title-md text-slate-ink">
              Provider
            </h2>
            <div className="flex flex-col gap-2">
              {providers.map((provider) => (
                <label
                  key={provider.id}
                  className={cn(
                    "flex cursor-pointer items-start gap-3 rounded-md border px-4 py-3",
                    form.provider === provider.id
                      ? "border-forest-emerald bg-primary-soft"
                      : "border-border-subtle hover:bg-light-surface-container-low",
                  )}
                >
                  <input
                    type="radio"
                    name="ai-provider"
                    className="accent-forest-emerald mt-1"
                    checked={form.provider === provider.id}
                    onChange={() => patch({ provider: provider.id })}
                  />
                  <span className="flex flex-col gap-0.5">
                    <span className="font-label text-label-md text-slate-ink">
                      {provider.label}
                    </span>
                    <span className="font-body text-body-sm text-slate-muted">
                      {provider.hint}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </section>

          <section className="border-border-subtle bg-card-bg flex flex-col gap-4 rounded-md border p-6">
            <h2 className="font-title text-title-md text-slate-ink">
              Connection details
            </h2>

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-sm text-slate-muted">
                Base URL
                {(form.deployment === "local" ||
                  form.provider === "openai-compatible") && (
                  <span className="text-error"> *</span>
                )}
              </span>
              <input
                type="url"
                value={form.baseUrl}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, baseUrl: e.target.value }))
                }
                placeholder={
                  defaultBaseUrl(form.deployment, form.provider)
                    ? `e.g. ${defaultBaseUrl(form.deployment, form.provider)}`
                    : "e.g. https://api.example.com/v1"
                }
                className="border-border-subtle font-body text-body-md text-slate-ink focus:border-forest-emerald focus:ring-forest-emerald bg-card-bg rounded border px-3 py-2.5 focus:ring-1 focus:outline-none"
              />
            </label>

            {form.deployment === "remote" && (
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-sm text-slate-muted">
                  API key <span className="text-error">*</span>
                </span>
                <input
                  type="password"
                  autoComplete="off"
                  value={form.apiKey}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, apiKey: e.target.value }))
                  }
                  placeholder={`e.g. ${apiKeyPlaceholder(form.provider)}`}
                  className="border-border-subtle font-body text-body-md text-slate-ink focus:border-forest-emerald focus:ring-forest-emerald bg-card-bg rounded border px-3 py-2.5 focus:ring-1 focus:outline-none"
                />
                <span className="font-body text-body-sm text-slate-muted">
                  Prefer setting{" "}
                  <code className="font-mono text-xs">AI_API_KEY</code> in{" "}
                  <code className="font-mono text-xs">.env</code>. Not stored in
                  localStorage.
                </span>
              </label>
            )}

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-sm text-slate-muted">
                Model <span className="text-error">*</span>
              </span>
              <input
                type="text"
                value={form.model}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, model: e.target.value }))
                }
                placeholder={
                  defaultModel(form.deployment, form.provider)
                    ? `e.g. ${defaultModel(form.deployment, form.provider)}`
                    : "e.g. my-model-id"
                }
                className="border-border-subtle font-body text-body-md text-slate-ink focus:border-forest-emerald focus:ring-forest-emerald bg-card-bg rounded border px-3 py-2.5 focus:ring-1 focus:outline-none"
              />
              <span className="font-body text-body-sm text-slate-muted">
                {MODEL_HINTS[form.provider]}
              </span>
            </label>
          </section>

          <footer className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void onApply()}
              disabled={!formReady || verifying}
              className="bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-on-primary-soft focus-visible:ring-forest-emerald inline-flex items-center justify-center rounded px-5 py-3 transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
            >
              {verifying ? "Testing connection…" : "Test & connect"}
            </button>
            <button
              type="button"
              onClick={() => {
                resetToEnv();
                setError(null);
              }}
              className="border-border-subtle font-label text-label-md text-slate-muted hover:text-slate-ink hover:bg-light-surface-container-low inline-flex items-center rounded border px-4 py-3 transition-colors"
            >
              Reset to .env
            </button>
            {!formReady && (
              <span className="font-body text-body-sm text-slate-muted">
                Required:{" "}
                {missingFields().join(", ") || "complete the fields above"}
              </span>
            )}
          </footer>
        </div>
      </main>
    </>
  );
}
