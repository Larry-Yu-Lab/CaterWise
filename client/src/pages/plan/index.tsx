import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  FolderOpen,
  Minus,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { useEffect, useMemo, useRef, useState } from "react";

import { AiReplyText } from "@/components/planning/AiReplyText";
import { AusAddressInput } from "@/components/planning/AusAddressInput";
import { PlanningShell } from "@/components/planning/PlanningShell";
import { useAiSettings } from "@/context/AiSettingsContext";
import { usePlanning } from "@/context/PlanningContext";
import { AGE_OPTIONS, DURATION_OPTIONS } from "@/data/mock-plan";
import {
  callAiAgent,
  callPlanningEngine,
  displayAiReply,
  PROCEED_AGENT_PROMPT,
} from "@/lib/ai-agent";
import type { ParsedFileResult } from "@/lib/engine/file-parser";
import { cn } from "@/lib/utils";

function formatDisplayDate(isoDate: string) {
  if (!isoDate) return "Date";
  const date = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(date.getTime())) return isoDate;
  return date.toLocaleDateString("en-AU", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatDisplayTime(time: string) {
  if (!time) return "Time";
  const [hours, minutes] = time.split(":").map(Number);
  if (Number.isNaN(hours) || Number.isNaN(minutes)) return time;
  const date = new Date();
  date.setHours(hours, minutes, 0, 0);
  return date.toLocaleTimeString("en-AU", {
    hour: "numeric",
    minute: "2-digit",
  });
}

export default function EventParametersPage() {
  const router = useRouter();
  const {
    draft,
    setDraft,
    updateDraft,
    proceedWithConstraints,
    setAiAgentReply,
    aiAgentReply,
    clearAllData,
    ageLabel,
    durationLabel,
  } = usePlanning();
  const { connected: aiConnected, settings: aiSettings } = useAiSettings();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const agentPanelRef = useRef<HTMLDivElement>(null);
  const [showCustomDietary, setShowCustomDietary] = useState(false);
  const [customName, setCustomName] = useState("");
  const [customCount, setCustomCount] = useState(1);
  const [dragActive, setDragActive] = useState(false);
  const [parsingFiles, setParsingFiles] = useState(false);
  const [showPasteImport, setShowPasteImport] = useState(false);
  const [pasteInput, setPasteInput] = useState("");
  const [fileParseNotice, setFileParseNotice] = useState<{
    tone: "success" | "info" | "error";
    text: string;
    labels?: string[];
    missing?: string[];
  } | null>(null);
  const [agentLoading, setAgentLoading] = useState(false);
  const [agentError, setAgentError] = useState<string | null>(null);

  const guestValid = draft.guestCount >= 10;
  const budgetValid = draft.budget > 0;
  const locationValid = draft.location.trim().length > 0;

  const dateMissing = draft.eventDate.trim().length === 0;
  const timeMissing = draft.eventTime.trim().length === 0;
  const dateInPast = useMemo(() => {
    if (!draft.eventDate) return false;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const selected = new Date(`${draft.eventDate}T00:00:00`);
    return selected < today;
  }, [draft.eventDate]);
  const datetimeValid = !dateMissing && !timeMissing && !dateInPast;

  const activeDietary = draft.dietary.filter((d) => d.active);
  const dietaryTotal = activeDietary.reduce((sum, d) => sum + d.count, 0);
  const dietaryOverGuestCap = activeDietary.some(
    (d) => d.count > draft.guestCount,
  );
  const dietarySumOverGuests = dietaryTotal > draft.guestCount;
  const dietaryMissingCount = activeDietary.some((d) => d.count < 1);
  const dietaryValid =
    activeDietary.length === 0 ||
    (!dietaryOverGuestCap && !dietarySumOverGuests && !dietaryMissingCount);

  const formValid =
    guestValid && budgetValid && locationValid && datetimeValid && dietaryValid;
  const canProceed = formValid && !agentLoading;

  async function onProceed(navigateToCompare = false) {
    if (!canProceed) return;
    setAgentError(null);
    setAiAgentReply(null);
    setAgentLoading(true);
    window.setTimeout(() => {
      agentPanelRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    }, 50);
    try {
      const payload = proceedWithConstraints();
      const result = aiConnected
        ? await callAiAgent({
            settings: aiSettings,
            context: payload,
            prompt: PROCEED_AGENT_PROMPT,
          })
        : await callPlanningEngine(payload);
      if (!result.ok) {
        setAgentError(result.error);
        return;
      }
      setAiAgentReply(result.reply);
      if (navigateToCompare) {
        void router.push("/plan/compare");
      }
    } catch (err) {
      setAgentError(
        err instanceof Error
          ? err.message
          : "Failed to generate recommendations",
      );
    } finally {
      setAgentLoading(false);
    }
  }

  const costPerHead =
    draft.guestCount > 0 ? draft.budget / draft.guestCount : 0;
  const showBudgetWarning =
    draft.guestCount > 0 && draft.budget > 0 && costPerHead < 14;

  const foodVolume = useMemo(() => {
    if (draft.guestCount <= 0) return null;
    const base = Math.round(
      draft.guestCount * draft.ageFactor * draft.durationFactor,
    );
    return Math.round(base / 5) * 5;
  }, [draft.guestCount, draft.ageFactor, draft.durationFactor]);

  // Keep dietary counts within the current guest count.
  useEffect(() => {
    setDraft((prev) => {
      let changed = false;
      const dietary = prev.dietary.map((tag) => {
        if (tag.count <= prev.guestCount) return tag;
        changed = true;
        return { ...tag, count: prev.guestCount };
      });
      return changed ? { ...prev, dietary } : prev;
    });
  }, [draft.guestCount, setDraft]);

  function applyParsedResult(
    results: { sourceName: string; data: ParsedFileResult }[],
    fallbackNote: string | null,
  ) {
    const collectedLabels: string[] = [];
    const summaries: string[] = [];
    let mergedMissing: string[] = [];

    for (const { sourceName, data } of results) {
      if (data.summary) summaries.push(`${sourceName}: ${data.summary}`);
      const ext = data.extracted;
      if (Object.keys(ext).length === 0) continue;

      collectedLabels.push(...data.extractedLabels);
      setDraft((prev) => {
        const nextGuestCount = ext.guestCount ?? prev.guestCount;
        const nextDietary = prev.dietary.map((d) => ({ ...d }));
        if (ext.dietary && ext.dietary.length > 0) {
          for (const incoming of ext.dietary) {
            if (!incoming.active || incoming.count <= 0) continue;
            const match = nextDietary.find(
              (d) => d.name.toLowerCase() === incoming.name.toLowerCase(),
            );
            const cappedCount = Math.min(incoming.count, nextGuestCount);
            if (match) {
              match.active = true;
              match.count = cappedCount;
            } else {
              nextDietary.push({
                ...incoming,
                count: cappedCount,
              });
            }
          }
        }
        const merged = {
          ...prev,
          guestCount: nextGuestCount,
          budget: ext.budget ?? prev.budget,
          location: ext.location ?? prev.location,
          eventDate: ext.eventDate ?? prev.eventDate,
          eventTime: ext.eventTime ?? prev.eventTime,
          ageFactor: ext.ageFactor ?? prev.ageFactor,
          durationFactor: ext.durationFactor ?? prev.durationFactor,
          genderMalePct: ext.genderMalePct ?? prev.genderMalePct,
          dietary: nextDietary,
        };
        const missing: string[] = [];
        if (merged.guestCount < 10) missing.push("Guest Count (10+)");
        if (merged.budget <= 0) missing.push("Budget Ceiling");
        if (!merged.location.trim()) missing.push("Venue Address");
        if (!merged.eventDate.trim()) missing.push("Event Date");
        if (!merged.eventTime.trim()) missing.push("Serving Time");
        mergedMissing = missing;
        return merged;
      });
    }

    if (summaries.length > 0) {
      setDraft((prev) => ({
        ...prev,
        uploadedFileSummary: summaries.join("\n").slice(0, 1200),
      }));
    }

    const uniqueLabels = Array.from(new Set(collectedLabels));
    if (uniqueLabels.length > 0) {
      setFileParseNotice({
        tone: "success",
        text: `Translated ${results.map((r) => r.sourceName).join(", ")} into event constraints:`,
        labels: uniqueLabels,
        missing: mergedMissing,
      });
    } else if (fallbackNote) {
      setFileParseNotice({ tone: "info", text: fallbackNote });
    }
  }

  async function addFiles(fileList: FileList | null) {
    if (!fileList?.length) return;
    const files = Array.from(fileList);
    const names = files.map((f) => f.name);
    setDraft((prev) => ({
      ...prev,
      uploadedFiles: Array.from(new Set([...prev.uploadedFiles, ...names])),
    }));

    setParsingFiles(true);
    setFileParseNotice(null);

    try {
      const parsedItems: { sourceName: string; data: ParsedFileResult }[] = [];
      let fallbackNote: string | null = null;

      for (const file of files) {
        const buffer = await file.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        let binary = "";
        for (let i = 0; i < bytes.length; i += 8192) {
          binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
        }
        const contentBase64 = window.btoa(binary);

        const res = await fetch("/api/plan/parse-file", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ filename: file.name, contentBase64 }),
        });
        const data = (await res.json()) as
          ParsedFileResult | { ok: false; error: string };
        if (!data.ok) {
          fallbackNote = data.error;
          continue;
        }
        if (data.note) fallbackNote = data.note;
        parsedItems.push({ sourceName: file.name, data });
      }

      applyParsedResult(parsedItems, fallbackNote);
    } catch {
      setFileParseNotice({
        tone: "info",
        text: "File attached by name; could not auto-parse contents.",
      });
    } finally {
      setParsingFiles(false);
    }
  }

  async function importFromPaste() {
    const trimmed = pasteInput.trim();
    if (!trimmed) return;
    setParsingFiles(true);
    setFileParseNotice(null);
    const isUrl = /^https?:\/\/docs\.google\.com\//i.test(trimmed);

    try {
      const res = await fetch("/api/plan/parse-file", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(isUrl ? { url: trimmed } : { text: trimmed }),
      });
      const data = (await res.json()) as
        ParsedFileResult | { ok: false; error: string };
      if (!data.ok) {
        setFileParseNotice({ tone: "error", text: data.error });
        return;
      }

      const sourceName = isUrl ? "Google Doc / Sheet" : "Pasted brief";
      setDraft((prev) => ({
        ...prev,
        uploadedFiles: Array.from(new Set([...prev.uploadedFiles, sourceName])),
      }));
      applyParsedResult([{ sourceName, data }], data.note ?? null);
      if (data.extractedLabels.length > 0) {
        setShowPasteImport(false);
      }
    } catch {
      setFileParseNotice({
        tone: "error",
        text: "Could not parse the pasted brief or link. Try downloading as .docx / .xlsx / .pdf and dropping it above.",
      });
    } finally {
      setParsingFiles(false);
    }
  }

  function toggleDietary(id: string) {
    setDraft((prev) => ({
      ...prev,
      dietary: prev.dietary.map((d) => {
        if (d.id !== id) return d;
        const nextActive = !d.active;
        return {
          ...d,
          active: nextActive,
          count: nextActive ? Math.max(d.count, 1) : d.count,
        };
      }),
    }));
  }

  function updateDietaryCount(id: string, rawCount: number) {
    const capped = Math.min(
      Math.max(0, rawCount),
      Math.max(0, draft.guestCount),
    );
    setDraft((prev) => ({
      ...prev,
      dietary: prev.dietary.map((d) =>
        d.id === id ? { ...d, count: capped } : d,
      ),
    }));
  }

  function confirmCustomDietary() {
    const name = customName.trim();
    if (!name) return;
    const count = Math.min(
      Math.max(1, customCount || 1),
      Math.max(1, draft.guestCount),
    );
    setDraft((prev) => ({
      ...prev,
      dietary: [
        ...prev.dietary,
        {
          id: `custom-${Date.now()}`,
          name,
          count,
          active: true,
        },
      ],
    }));
    setCustomName("");
    setCustomCount(1);
    setShowCustomDietary(false);
  }

  return (
    <>
      <Head>
        <title>Event Parameters — CaterWise</title>
      </Head>
      <PlanningShell step={1}>
        <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-10 sm:px-8">
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,65fr)_minmax(0,35fr)]">
            <div className="flex flex-col gap-6">
              {/* Import dropzone */}
              <section className="border-border-subtle bg-card-bg flex flex-col gap-3.5 rounded-md border p-6">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Upload
                      className="text-forest-emerald h-5 w-5"
                      aria-hidden
                    />
                    <h2 className="font-title text-title-md text-slate-ink">
                      Import Event Brief or Guest Sheet
                    </h2>
                  </div>
                  <span className="border-border-subtle bg-light-surface-container-low font-label text-label-sm text-slate-muted rounded-full border px-2.5 py-0.5">
                    Optional • Auto-fills fields
                  </span>
                </div>

                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => fileInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      fileInputRef.current?.click();
                    }
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragActive(false);
                    void addFiles(e.dataTransfer.files);
                  }}
                  className={cn(
                    "border-border-strong bg-canvas-bg flex cursor-pointer flex-wrap items-center justify-between gap-4 rounded border border-dashed px-5 py-4 transition-colors",
                    dragActive && "border-forest-emerald bg-primary-soft",
                    "hover:border-forest-emerald",
                  )}
                >
                  <div className="flex items-center gap-3.5">
                    <span className="border-border-subtle bg-card-bg text-slate-muted inline-flex h-10 w-10 shrink-0 items-center justify-center rounded border">
                      <FileText className="h-5 w-5" aria-hidden />
                    </span>
                    <div className="flex flex-col gap-0.5">
                      <span className="font-label text-label-md text-slate-ink">
                        Drop an Excel sheet, Word / Google Doc export, or PDF
                      </span>
                      <span className="font-body text-body-sm text-slate-muted">
                        Supports .xlsx, .csv, .docx, .odt, .rtf, .html, .pdf,
                        and .txt — auto-fills all constraints
                      </span>
                    </div>
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv,.tsv,.doc,.docx,.odt,.rtf,.html,.htm,.pdf,.txt"
                    multiple
                    className="sr-only"
                    onChange={(e) => {
                      void addFiles(e.target.files);
                      e.target.value = "";
                    }}
                  />
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      fileInputRef.current?.click();
                    }}
                    className="border-border-strong bg-card-bg font-label text-label-md text-slate-ink hover:bg-light-surface-container-low focus-visible:ring-forest-emerald inline-flex shrink-0 items-center gap-1.5 rounded border px-3.5 py-2 transition-colors focus-visible:ring-2 focus-visible:outline-none"
                  >
                    <FolderOpen
                      className="text-slate-muted h-4 w-4"
                      aria-hidden
                    />
                    Select Files
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setShowPasteImport((v) => !v)}
                    className="font-label text-label-sm text-light-primary hover:underline focus-visible:outline-none"
                  >
                    {showPasteImport
                      ? "Hide paste box"
                      : "Or paste a Google Doc / Sheet link or brief text"}
                  </button>
                </div>

                {showPasteImport && (
                  <div className="bg-canvas-bg border-border-subtle flex flex-col gap-2.5 rounded border p-3.5">
                    <textarea
                      rows={3}
                      value={pasteInput}
                      onChange={(e) => setPasteInput(e.target.value)}
                      placeholder="Paste a public https://docs.google.com/... link or event brief (e.g. '75 guests, $1,200 budget, Bloom WA Perth, Nov 14 at 12:30 PM, 6 GF, 4 Vegan, 8 Halal')…"
                      className="border-border-subtle bg-card-bg font-body text-body-sm text-slate-ink placeholder:text-slate-muted focus:border-forest-emerald focus:ring-forest-emerald w-full rounded border px-3 py-2 focus:ring-1 focus:outline-none"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        disabled={parsingFiles || !pasteInput.trim()}
                        onClick={() => void importFromPaste()}
                        className="bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-on-primary-soft inline-flex items-center gap-1.5 rounded px-3.5 py-1.5 transition-colors disabled:opacity-50"
                      >
                        Extract Constraints
                      </button>
                    </div>
                  </div>
                )}

                {parsingFiles && (
                  <p className="font-body text-body-sm text-slate-muted animate-pulse">
                    Translating document into event constraints…
                  </p>
                )}

                {fileParseNotice && (
                  <div
                    className={cn(
                      "flex flex-col gap-2.5 rounded border px-3.5 py-3",
                      fileParseNotice.tone === "success"
                        ? "bg-primary-soft border-forest-emerald text-on-primary-soft"
                        : fileParseNotice.tone === "error"
                          ? "bg-error-soft border-error/30 text-on-error-soft"
                          : "bg-warning-soft border-warning-border text-on-warning-soft",
                    )}
                  >
                    <p className="font-body text-body-sm font-medium">
                      {fileParseNotice.text}
                    </p>
                    {fileParseNotice.labels &&
                      fileParseNotice.labels.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {fileParseNotice.labels.map((label) => (
                            <span
                              key={label}
                              className="bg-card-bg/90 border-forest-emerald/40 font-label text-label-sm text-slate-ink rounded-full border px-2.5 py-0.5 tabular-nums"
                            >
                              {label}
                            </span>
                          ))}
                        </div>
                      )}
                    {fileParseNotice.missing &&
                      fileParseNotice.missing.length > 0 && (
                        <p className="font-body text-body-sm text-slate-muted">
                          Still needed below:{" "}
                          {fileParseNotice.missing.join(", ")}
                        </p>
                      )}
                    {fileParseNotice.tone === "success" && formValid && (
                      <div className="pt-0.5">
                        <button
                          type="button"
                          disabled={!canProceed}
                          onClick={() => void onProceed(true)}
                          className="bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-on-primary-soft focus-visible:ring-forest-emerald inline-flex items-center gap-1.5 rounded px-3.5 py-2 transition-colors focus-visible:ring-2 focus-visible:outline-none"
                        >
                          {agentLoading
                            ? "Generating plan…"
                            : "Proceed to Vendor Comparison"}
                          <ArrowRight className="h-4 w-4" aria-hidden />
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {draft.uploadedFiles.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {draft.uploadedFiles.map((name) => (
                      <span
                        key={name}
                        className="bg-primary-soft border-forest-emerald text-on-primary-soft font-label text-label-sm inline-flex items-center gap-2 rounded-full border py-1.5 pr-2 pl-3"
                      >
                        <CheckCircle2
                          className="text-forest-emerald h-3.5 w-3.5"
                          aria-hidden
                        />
                        {name}
                        <button
                          type="button"
                          aria-label={`Remove ${name}`}
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              uploadedFiles: prev.uploadedFiles.filter(
                                (f) => f !== name,
                              ),
                            }))
                          }
                          className="hover:bg-card-bg inline-flex h-4 w-4 items-center justify-center rounded-full"
                        >
                          <X className="h-3 w-3" aria-hidden />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </section>

              {/* Constraints form */}
              <article className="border-border-subtle bg-card-bg flex flex-col gap-6 rounded-md border p-6 sm:p-8">
                <header className="border-border-subtle flex flex-col gap-1.5 border-b pb-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <h1 className="font-headline text-headline-lg text-slate-ink text-balance">
                      Set Your Hard Constraints
                    </h1>
                    <button
                      type="button"
                      onClick={() => {
                        clearAllData();
                        setShowCustomDietary(false);
                        setCustomName("");
                        setCustomCount(1);
                        setDragActive(false);
                        setFileParseNotice(null);
                        setShowPasteImport(false);
                        setPasteInput("");
                      }}
                      className="border-border-subtle bg-card-bg font-label text-label-md text-slate-muted hover:text-slate-ink hover:bg-light-surface-container-low focus-visible:ring-forest-emerald inline-flex shrink-0 items-center rounded border px-3.5 py-2 transition-colors focus-visible:ring-2 focus-visible:outline-none"
                    >
                      Clear all
                    </button>
                  </div>
                  <p className="font-body text-body-md text-slate-muted">
                    Required to calculate exact quantities and filter local
                    vendors.
                  </p>
                </header>

                <form
                  className="flex flex-col gap-6"
                  onSubmit={(e) => e.preventDefault()}
                  noValidate
                >
                  <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-2">
                    {/* Guest count */}
                    <div className="flex flex-col gap-1.5">
                      <label className="flex items-center justify-between">
                        <span className="font-label text-label-md text-slate-ink">
                          Guest Count
                        </span>
                        {guestValid && (
                          <span className="font-label text-label-sm text-on-primary-soft inline-flex items-center gap-1">
                            <CheckCircle2
                              className="text-forest-emerald h-3.5 w-3.5"
                              aria-hidden
                            />
                            Valid
                          </span>
                        )}
                      </label>
                      <div className="border-border-subtle focus-within:border-forest-emerald focus-within:ring-forest-emerald bg-card-bg flex items-center rounded border transition-colors focus-within:ring-1">
                        <button
                          type="button"
                          aria-label="Decrease guest count"
                          onClick={() =>
                            updateDraft({
                              guestCount: Math.max(0, draft.guestCount - 1),
                            })
                          }
                          className="text-slate-muted hover:text-slate-ink hover:bg-light-surface-container-low border-border-subtle inline-flex h-10 w-10 items-center justify-center rounded-l border-r"
                        >
                          <Minus className="h-4 w-4" aria-hidden />
                        </button>
                        <div className="flex flex-1 items-center justify-center gap-1.5 px-3">
                          <input
                            type="number"
                            min={1}
                            max={5000}
                            value={draft.guestCount}
                            onChange={(e) =>
                              updateDraft({
                                guestCount: parseInt(e.target.value, 10) || 0,
                              })
                            }
                            className="font-body text-body-md text-slate-ink w-16 border-0 bg-transparent p-0 text-center font-medium tabular-nums focus:ring-0 focus:outline-none"
                          />
                          <span className="font-body text-body-sm text-slate-muted">
                            guests
                          </span>
                        </div>
                        <button
                          type="button"
                          aria-label="Increase guest count"
                          onClick={() =>
                            updateDraft({ guestCount: draft.guestCount + 1 })
                          }
                          className="text-slate-muted hover:text-slate-ink hover:bg-light-surface-container-low border-border-subtle inline-flex h-10 w-10 items-center justify-center rounded-r border-l"
                        >
                          <Plus className="h-4 w-4" aria-hidden />
                        </button>
                      </div>
                      <span className="font-body text-body-sm text-slate-muted">
                        Minimum 10 guests for local catering delivery.
                      </span>
                      {!guestValid && (
                        <span
                          role="alert"
                          className="font-body text-body-sm text-error"
                        >
                          Enter at least 10 guests to calculate portions.
                        </span>
                      )}
                    </div>

                    {/* Budget */}
                    <div className="flex flex-col gap-1.5">
                      <label className="flex items-center justify-between">
                        <span className="font-label text-label-md text-slate-ink">
                          Total Budget Ceiling
                        </span>
                        {budgetValid && (
                          <span className="font-label text-label-sm text-on-primary-soft inline-flex items-center gap-1">
                            <CheckCircle2
                              className="text-forest-emerald h-3.5 w-3.5"
                              aria-hidden
                            />
                            Valid
                          </span>
                        )}
                      </label>
                      <div
                        className={cn(
                          "bg-card-bg relative flex items-center rounded border transition-colors focus-within:ring-1",
                          budgetValid
                            ? "border-border-subtle focus-within:border-forest-emerald focus-within:ring-forest-emerald"
                            : "border-error focus-within:border-error focus-within:ring-error",
                        )}
                      >
                        <span className="font-body text-body-md text-slate-muted pr-1 pl-3.5 font-medium select-none">
                          $
                        </span>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={
                            draft.budget > 0
                              ? draft.budget.toLocaleString()
                              : ""
                          }
                          placeholder="e.g. 1,200"
                          onChange={(e) => {
                            const cleaned = e.target.value.replace(
                              /[^0-9.]/g,
                              "",
                            );
                            updateDraft({
                              budget: cleaned ? parseFloat(cleaned) : 0,
                            });
                          }}
                          className="font-body text-body-md text-slate-ink placeholder:text-slate-muted w-full border-0 bg-transparent py-2.5 pr-3.5 pl-1 font-medium tabular-nums focus:ring-0 focus:outline-none"
                        />
                      </div>
                      <span className="font-body text-body-sm text-slate-muted">
                        Includes food, packaging, and local delivery fees.
                      </span>
                      {!budgetValid && (
                        <span
                          role="alert"
                          className="font-body text-body-sm text-error"
                        >
                          Enter a total budget ceiling to filter vendors.
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-2">
                    {/* Location */}
                    <label className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-label text-label-md text-slate-ink">
                          Event Location / Venue Address
                        </span>
                        {locationValid && (
                          <span className="font-label text-label-sm text-on-primary-soft inline-flex items-center gap-1">
                            <CheckCircle2
                              className="text-forest-emerald h-3.5 w-3.5"
                              aria-hidden
                            />
                            Valid
                          </span>
                        )}
                      </div>
                      <AusAddressInput
                        value={draft.location}
                        valid={locationValid}
                        onChange={(location) => updateDraft({ location })}
                      />
                      <span className="font-body text-body-sm text-slate-muted">
                        Search and select an Australian address to verify vendor
                        delivery radius.
                      </span>
                      {!locationValid && (
                        <span
                          role="alert"
                          className="font-body text-body-sm text-error"
                        >
                          Enter a venue address to check local logistics.
                        </span>
                      )}
                    </label>

                    {/* Date / time */}
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-label text-label-md text-slate-ink">
                          Event Date & Serving Time Window
                        </span>
                        {datetimeValid && (
                          <span className="font-label text-label-sm text-on-primary-soft inline-flex items-center gap-1">
                            <CheckCircle2
                              className="text-forest-emerald h-3.5 w-3.5"
                              aria-hidden
                            />
                            Valid
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="relative flex items-center">
                          <Calendar
                            className="text-slate-muted pointer-events-none absolute left-3 h-4 w-4"
                            aria-hidden
                          />
                          <input
                            type="date"
                            aria-label="Event Date"
                            value={draft.eventDate}
                            onChange={(e) =>
                              updateDraft({ eventDate: e.target.value })
                            }
                            className={cn(
                              "font-body text-body-md text-slate-ink bg-card-bg w-full rounded border py-2.5 pr-3 pl-9 tabular-nums transition-colors focus:ring-1 focus:outline-none",
                              dateMissing || dateInPast
                                ? "border-error focus:border-error focus:ring-error"
                                : "border-border-subtle focus:border-forest-emerald focus:ring-forest-emerald",
                            )}
                          />
                        </div>
                        <div className="relative flex items-center">
                          <Clock
                            className="text-slate-muted pointer-events-none absolute left-3 h-4 w-4"
                            aria-hidden
                          />
                          <input
                            type="time"
                            aria-label="Serving Time Window"
                            value={draft.eventTime}
                            onChange={(e) =>
                              updateDraft({ eventTime: e.target.value })
                            }
                            className={cn(
                              "font-body text-body-md text-slate-ink bg-card-bg w-full rounded border py-2.5 pr-3 pl-9 tabular-nums transition-colors focus:ring-1 focus:outline-none",
                              timeMissing
                                ? "border-error focus:border-error focus:ring-error"
                                : "border-border-subtle focus:border-forest-emerald focus:ring-forest-emerald",
                            )}
                          />
                        </div>
                      </div>
                      <span className="font-body text-body-sm text-slate-muted">
                        30-minute arrival buffer added automatically.
                      </span>
                      {dateMissing && (
                        <span
                          role="alert"
                          className="font-body text-body-sm text-error"
                        >
                          Choose an event date.
                        </span>
                      )}
                      {!dateMissing && dateInPast && (
                        <span
                          role="alert"
                          className="font-body text-body-sm text-error"
                        >
                          Event date must be today or in the future.
                        </span>
                      )}
                      {timeMissing && (
                        <span
                          role="alert"
                          className="font-body text-body-sm text-error"
                        >
                          Choose a serving time window.
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Dietary */}
                  <div className="border-border-subtle flex flex-col gap-2.5 border-t pt-2">
                    <div className="flex items-center justify-between">
                      <span className="font-label text-label-md text-slate-ink">
                        Dietary Requirements
                      </span>
                      <span className="font-body text-body-sm text-slate-muted tabular-nums">
                        {dietaryTotal} tagged guests across{" "}
                        {activeDietary.length} requirement
                        {activeDietary.length === 1 ? "" : "s"}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
                      {draft.dietary.map((tag) => (
                        <div
                          key={tag.id}
                          className="inline-flex items-center gap-2"
                        >
                          <button
                            type="button"
                            aria-pressed={tag.active}
                            onClick={() => toggleDietary(tag.id)}
                            className={cn(
                              "font-label text-label-md focus-visible:ring-forest-emerald inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 transition-colors focus-visible:ring-2 focus-visible:outline-none",
                              tag.active
                                ? "bg-primary-soft border-forest-emerald text-on-primary-soft border"
                                : "bg-card-bg border-border-subtle text-slate-ink hover:bg-light-surface-container-low border",
                            )}
                          >
                            {tag.active && (
                              <CheckCircle2
                                className="text-forest-emerald h-4 w-4"
                                aria-hidden
                              />
                            )}
                            <span>{tag.name}</span>
                          </button>

                          {tag.active && (
                            <input
                              type="number"
                              min={1}
                              max={draft.guestCount}
                              value={tag.count || ""}
                              onChange={(e) =>
                                updateDietaryCount(
                                  tag.id,
                                  parseInt(e.target.value, 10) || 0,
                                )
                              }
                              aria-label={`${tag.name} guest count`}
                              title={`Max ${draft.guestCount} guests`}
                              placeholder="0"
                              className={cn(
                                "font-body text-body-sm text-slate-ink bg-card-bg h-8 w-14 shrink-0 rounded border px-2 text-center tabular-nums focus:ring-1 focus:outline-none",
                                tag.count > draft.guestCount || tag.count < 1
                                  ? "border-error focus:border-error focus:ring-error"
                                  : "border-border-subtle focus:border-forest-emerald focus:ring-forest-emerald",
                              )}
                            />
                          )}
                        </div>
                      ))}

                      <button
                        type="button"
                        onClick={() => setShowCustomDietary((v) => !v)}
                        className="bg-card-bg border-border-strong font-label text-label-md text-slate-muted hover:text-slate-ink hover:border-slate-ink focus-visible:ring-forest-emerald inline-flex items-center gap-1.5 rounded-full border border-dashed px-3.5 py-1.5 transition-colors focus-visible:ring-2 focus-visible:outline-none"
                      >
                        <Plus className="h-4 w-4" aria-hidden />
                        Add Dietary
                      </button>
                    </div>

                    {showCustomDietary && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <input
                          type="text"
                          placeholder="e.g., Dairy-Free"
                          value={customName}
                          onChange={(e) => setCustomName(e.target.value)}
                          className="border-border-subtle font-body text-body-sm text-slate-ink focus:border-forest-emerald focus:ring-forest-emerald bg-card-bg w-44 rounded border px-3 py-1.5 focus:ring-1 focus:outline-none"
                        />
                        <input
                          type="number"
                          min={1}
                          max={draft.guestCount}
                          value={customCount}
                          onChange={(e) =>
                            setCustomCount(
                              Math.min(
                                Math.max(1, parseInt(e.target.value, 10) || 1),
                                Math.max(1, draft.guestCount),
                              ),
                            )
                          }
                          aria-label="Guest count for dietary tag"
                          className="border-border-subtle font-body text-body-sm text-slate-ink focus:border-forest-emerald focus:ring-forest-emerald bg-card-bg w-20 rounded border px-3 py-1.5 tabular-nums focus:ring-1 focus:outline-none"
                        />
                        <span className="font-body text-body-sm text-slate-muted">
                          of {draft.guestCount} guests
                        </span>
                        <button
                          type="button"
                          onClick={confirmCustomDietary}
                          className="bg-light-primary text-light-on-primary font-label text-label-sm rounded px-3 py-1.5"
                        >
                          Add
                        </button>
                      </div>
                    )}

                    {dietaryMissingCount && (
                      <span
                        role="alert"
                        className="font-body text-body-sm text-error"
                      >
                        Enter at least 1 guest for each selected dietary
                        requirement.
                      </span>
                    )}
                    {dietaryOverGuestCap && (
                      <span
                        role="alert"
                        className="font-body text-body-sm text-error"
                      >
                        Each dietary count cannot exceed the total guest count (
                        {draft.guestCount}).
                      </span>
                    )}
                    {dietarySumOverGuests && (
                      <span
                        role="alert"
                        className="font-body text-body-sm text-error"
                      >
                        Combined dietary guests ({dietaryTotal}) cannot exceed
                        total guest count ({draft.guestCount}).
                      </span>
                    )}
                  </div>
                </form>
              </article>

              {/* Optional accordion */}
              <details
                open
                className="border-border-subtle bg-card-bg group rounded-md border"
              >
                <summary className="hover:bg-light-surface-container-low focus-visible:ring-forest-emerald flex cursor-pointer list-none items-center justify-between rounded-md px-6 py-4 transition-colors select-none focus-visible:ring-2 focus-visible:outline-none">
                  <div className="flex items-center gap-2.5">
                    <SlidersHorizontal
                      className="text-slate-muted h-5 w-5"
                      aria-hidden
                    />
                    <span className="font-title text-title-md text-slate-ink">
                      Optional Context (Improves Portion Accuracy)
                    </span>
                  </div>
                  <span className="text-slate-muted transition-transform group-open:rotate-180">
                    ▾
                  </span>
                </summary>
                <div className="border-border-subtle grid grid-cols-1 items-end gap-5 border-t px-6 pt-4 pb-6 md:grid-cols-3">
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-sm text-slate-muted">
                      Age Group
                    </span>
                    <select
                      value={draft.ageFactor}
                      onChange={(e) =>
                        updateDraft({ ageFactor: parseFloat(e.target.value) })
                      }
                      className="border-border-subtle font-body text-body-sm text-slate-ink focus:border-forest-emerald focus:ring-forest-emerald bg-card-bg w-full rounded border px-3 py-2 focus:ring-1 focus:outline-none"
                    >
                      {AGE_OPTIONS.map((opt) => (
                        <option key={opt.label} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <span className="font-label text-label-sm text-slate-muted">
                        Gender Ratio
                      </span>
                      <span className="font-label text-label-sm text-slate-ink tabular-nums">
                        {draft.genderMalePct}% M / {100 - draft.genderMalePct}%
                        F
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={draft.genderMalePct}
                      onChange={(e) =>
                        updateDraft({
                          genderMalePct: parseInt(e.target.value, 10),
                        })
                      }
                      aria-label="Male to female guest ratio"
                      className="bg-light-surface-container accent-forest-emerald h-1.5 w-full cursor-pointer appearance-none rounded-full"
                    />
                  </div>

                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-sm text-slate-muted">
                      Event Duration
                    </span>
                    <select
                      value={draft.durationFactor}
                      onChange={(e) =>
                        updateDraft({
                          durationFactor: parseFloat(e.target.value),
                        })
                      }
                      className="border-border-subtle font-body text-body-sm text-slate-ink focus:border-forest-emerald focus:ring-forest-emerald bg-card-bg w-full rounded border px-3 py-2 focus:ring-1 focus:outline-none"
                    >
                      {DURATION_OPTIONS.map((opt) => (
                        <option key={opt.label} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </details>
            </div>

            {/* Live sanity check */}
            <aside className="lg:sticky lg:top-24">
              <article className="border-border-subtle bg-card-bg flex flex-col gap-5 rounded-md border p-6">
                <header className="border-border-subtle flex items-center justify-between border-b pb-4">
                  <div className="flex flex-col gap-0.5">
                    <h2 className="font-headline text-headline-md text-slate-ink">
                      Live Sanity Check
                    </h2>
                    <p className="font-body text-body-sm text-slate-muted">
                      Real-time portion & budget baseline
                    </p>
                  </div>
                  <span
                    className={cn(
                      "font-label text-label-sm inline-flex items-center gap-1 rounded-full px-2.5 py-1",
                      formValid
                        ? "bg-primary-soft text-on-primary-soft"
                        : "bg-warning-soft text-on-warning-soft",
                    )}
                  >
                    <span
                      className={cn(
                        "h-1.5 w-1.5 rounded-full",
                        formValid ? "bg-forest-emerald" : "bg-warm-amber",
                      )}
                      aria-hidden
                    />
                    {formValid ? "Ready" : "Incomplete"}
                  </span>
                </header>

                <div className="flex flex-col gap-4">
                  <div className="bg-canvas-bg border-border-subtle flex flex-col gap-1 rounded border p-4">
                    <span className="font-label text-label-sm text-slate-muted">
                      Estimated Cost Per Head
                    </span>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-headline text-headline-lg text-slate-ink tabular-nums">
                        {draft.guestCount > 0 && draft.budget > 0
                          ? `$${costPerHead.toFixed(2)}/guest`
                          : "—"}
                      </span>
                      <span className="font-body text-body-sm text-slate-muted tabular-nums">
                        {draft.guestCount > 0 && draft.budget > 0
                          ? `$${draft.budget.toLocaleString()} ÷ ${draft.guestCount}`
                          : "Incomplete constraints"}
                      </span>
                    </div>
                  </div>

                  <div className="bg-canvas-bg border-border-subtle flex flex-col gap-1 rounded border p-4">
                    <span className="font-label text-label-sm text-slate-muted">
                      Recommended Total Food Volume
                    </span>
                    <span className="font-title text-title-md text-slate-ink tabular-nums">
                      {foodVolume != null
                        ? `~${foodVolume} portions + 15% buffer`
                        : "—"}
                    </span>
                    <span className="font-body text-body-sm text-slate-muted">
                      Calibrated for {ageLabel} · {durationLabel}
                    </span>
                  </div>
                </div>

                {showBudgetWarning && (
                  <div className="bg-warning-soft border-warning-border flex items-start gap-2.5 rounded border p-3.5">
                    <AlertTriangle
                      className="text-warm-amber mt-0.5 h-5 w-5 shrink-0"
                      aria-hidden
                    />
                    <p className="font-body text-body-sm text-on-warning-soft">
                      Per-head budget below $14.00 may restrict hot-tray
                      delivery options.
                    </p>
                  </div>
                )}

                <div className="border-border-subtle flex flex-col gap-2.5 border-t pt-2">
                  <div className="flex items-center justify-between">
                    <span className="font-body text-body-sm text-slate-muted">
                      Venue & Serving
                    </span>
                    <span className="font-label text-label-sm text-slate-ink text-right tabular-nums">
                      {draft.location || "No venue"} ·{" "}
                      {formatDisplayDate(draft.eventDate)},{" "}
                      {formatDisplayTime(draft.eventTime)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-body text-body-sm text-slate-muted">
                      Dietary Allocations
                    </span>
                    <span className="font-label text-label-sm text-slate-ink tabular-nums">
                      {dietaryTotal} tagged ({activeDietary.length} diet
                      {activeDietary.length === 1 ? "" : "s"})
                    </span>
                  </div>
                </div>

                <footer className="flex flex-col gap-2 pt-2">
                  <button
                    type="button"
                    disabled={!canProceed}
                    onClick={() => void onProceed()}
                    className={cn(
                      "font-label text-label-lg focus-visible:ring-forest-emerald inline-flex w-full items-center justify-center gap-2 rounded px-5 py-3 transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none",
                      canProceed
                        ? "bg-light-primary text-light-on-primary hover:bg-on-primary-soft"
                        : "bg-light-surface-container text-slate-muted border-border-subtle cursor-not-allowed border",
                    )}
                  >
                    {agentLoading
                      ? aiConnected
                        ? "Asking AI…"
                        : "Finding Vendors…"
                      : "Proceed"}
                    {!agentLoading && (
                      <Sparkles className="h-5 w-5" aria-hidden />
                    )}
                  </button>
                  {agentError && (
                    <p className="font-body text-body-sm text-on-error-soft text-center">
                      {agentError}
                    </p>
                  )}
                  <p className="font-body text-body-sm text-slate-muted text-center">
                    {agentLoading ? (
                      aiConnected ? (
                        "Sending event context + attachments to your AI provider…"
                      ) : (
                        "Calculating portions and ranking local Perth vendors…"
                      )
                    ) : !canProceed ? (
                      "Complete all mandatory constraints to continue."
                    ) : aiConnected ? (
                      `Uses your connected AI (${aiSettings.provider} · ${aiSettings.model}) with constraints + brief notes.`
                    ) : (
                      <>
                        Uses the built-in CaterWise Perth engine. You can also
                        connect OpenAI, Gemini, Anthropic, or Ollama in{" "}
                        <Link
                          href="/settings/ai"
                          className="font-label text-label-md text-light-primary underline underline-offset-2"
                        >
                          Setup AI
                        </Link>
                        .
                      </>
                    )}
                  </p>

                  <div
                    ref={agentPanelRef}
                    className="border-border-subtle bg-canvas-bg mt-1 flex min-h-[160px] flex-col gap-3 rounded-md border p-4"
                    aria-live="polite"
                    aria-busy={agentLoading}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Sparkles
                          className="text-forest-emerald h-4 w-4"
                          aria-hidden
                        />
                        <span className="font-title text-title-md text-slate-ink">
                          AI answer
                        </span>
                      </div>
                      {aiAgentReply && (
                        <span className="font-label text-label-sm text-slate-muted">
                          {aiAgentReply.provider} · {aiAgentReply.model}
                        </span>
                      )}
                    </div>

                    {agentLoading ? (
                      <p className="font-body text-body-sm text-slate-muted animate-pulse">
                        Waiting for the model…
                      </p>
                    ) : aiAgentReply ? (
                      <>
                        <div className="max-h-72 overflow-y-auto">
                          <AiReplyText
                            text={displayAiReply(aiAgentReply.reply)}
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => void router.push("/plan/compare")}
                          className="bg-light-primary text-light-on-primary font-label text-label-md hover:bg-on-primary-soft focus-visible:ring-forest-emerald inline-flex w-full items-center justify-center gap-2 rounded px-4 py-2.5 transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
                        >
                          Continue to vendors
                          <ArrowRight className="h-4 w-4" aria-hidden />
                        </button>
                      </>
                    ) : (
                      <p className="font-body text-body-sm text-slate-muted">
                        After you press Proceed, the AI will estimate how many
                        pizzas to order and recommend 2 nearby pizzerias.
                        Continue to vendors compares them using your form.
                      </p>
                    )}
                  </div>
                </footer>
              </article>
            </aside>
          </div>
        </main>
      </PlanningShell>
    </>
  );
}
