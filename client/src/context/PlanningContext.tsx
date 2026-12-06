import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  AGE_OPTIONS,
  DEFAULT_DIETARY,
  type DietaryTag,
  DURATION_OPTIONS,
} from "@/data/mock-plan";
import { formatFoodSelection } from "@/lib/engine/vendors";

/** Form fields from Food options through Event duration. */
export type EventConstraints = {
  foodTypes: string[];
  foodNotes: string;
  guestCount: number;
  budget: number;
  location: string;
  locationCoords?: { lat: number; lon: number } | null;
  eventDate: string;
  eventTime: string;
  dietary: DietaryTag[];
  ageFactor: number;
  genderMalePct: number;
  durationFactor: number;
};

export type PlanningDraft = EventConstraints & {
  selectedVendorId: string | null;
  selectedVendorLabel: string | null;
  uploadedFiles: string[];
  uploadedFileSummary?: string;
};

/** Full payload prepared for the AI agent after Proceed. */
export type AiAgentPayload = EventConstraints & {
  uploadedFiles: string[];
  uploadedFileSummary?: string;
  feedbackHistory?: string[];
  ageLabel: string;
  durationLabel: string;
  submittedAt: string;
};

const STORAGE_KEY = "caterwise-planning-draft-v5";
const SUBMITTED_KEY = "caterwise-submitted-constraints-v1";
const AI_PAYLOAD_KEY = "caterwise-ai-agent-payload-v1";
const AI_REPLY_KEY = "caterwise-ai-agent-reply-v1";

export type OrderBreakdownLine = {
  label: string;
  quantity: number;
  unitPriceAud: number | null;
  totalAud: number;
  slices?: number;
  dietaryType?: string;
  muted?: boolean;
};

export type AiPizzeriaOption = {
  id: string;
  name: string;
  cuisine?: string;
  unitLabel?: string;
  address: string;
  why: string;
  link: string;
  estimatedCostAud: number | null;
  etaMinutes: number | null;
  phone?: string;
  cutoffNote?: string;
  distanceKm?: number | null;
  rating?: number | null;
  deliveryFeeAud?: number | null;
  orderLines?: OrderBreakdownLine[];
  warnings?: string[];
  dataStatus?: "simulated" | "ai";
};

export type AiAgentReply = {
  reply: string;
  model: string;
  provider: string;
  prompt: string;
  createdAt: string;
  pizzaCount: number | null;
  idealPizzaCount: number | null;
  itemCount?: number | null;
  idealItemCount?: number | null;
  itemUnit?: string;
  budgetRealistic: boolean | null;
  budgetNote: string | null;
  pizzerias: AiPizzeriaOption[];
  source?: "llm" | "engine";
  otherVendors?: AiPizzeriaOption[];
  allergyWarning?: string | null;
  appliedFeedback?: string[];
  feedbackHistory?: string[];
};

function freshDietary(): DietaryTag[] {
  return DEFAULT_DIETARY.map((tag) => ({ ...tag }));
}

const defaultConstraints: EventConstraints = {
  foodTypes: [],
  foodNotes: "",
  guestCount: 20,
  budget: 0,
  location: "",
  locationCoords: null,
  eventDate: "",
  eventTime: "",
  dietary: freshDietary(),
  ageFactor: AGE_OPTIONS[0].value,
  genderMalePct: 60,
  durationFactor: DURATION_OPTIONS[0].value,
};

function createFreshDraft(): PlanningDraft {
  return {
    foodTypes: [],
    foodNotes: "",
    guestCount: 20,
    budget: 0,
    location: "",
    locationCoords: null,
    eventDate: "",
    eventTime: "",
    dietary: freshDietary(),
    ageFactor: AGE_OPTIONS[0].value,
    genderMalePct: 60,
    durationFactor: DURATION_OPTIONS[0].value,
    selectedVendorId: null,
    selectedVendorLabel: null,
    uploadedFiles: [],
    uploadedFileSummary: "",
  };
}

const defaultDraft: PlanningDraft = createFreshDraft();

function normalizeConstraints(
  raw: Partial<EventConstraints>,
): EventConstraints {
  const merged = { ...defaultConstraints, ...raw };
  if (!Array.isArray(merged.foodTypes)) {
    merged.foodTypes = [];
  }
  if (typeof merged.foodNotes !== "string") {
    merged.foodNotes = "";
  }
  if (merged.eventDate && !/^\d{4}-\d{2}-\d{2}$/.test(merged.eventDate)) {
    merged.eventDate = "";
  }
  if (merged.eventTime && !/^\d{2}:\d{2}$/.test(merged.eventTime)) {
    merged.eventTime = "";
  }
  if (!Array.isArray(merged.dietary)) {
    merged.dietary = freshDietary();
  }
  return merged;
}

function normalizeDraft(raw: Partial<PlanningDraft>): PlanningDraft {
  const constraints = normalizeConstraints(raw);
  return {
    ...defaultDraft,
    ...raw,
    ...constraints,
  };
}

function pickConstraints(draft: PlanningDraft): EventConstraints {
  return {
    foodTypes: [...draft.foodTypes],
    foodNotes: draft.foodNotes,
    guestCount: draft.guestCount,
    budget: draft.budget,
    location: draft.location,
    locationCoords: draft.locationCoords ?? null,
    eventDate: draft.eventDate,
    eventTime: draft.eventTime,
    dietary: draft.dietary.map((tag) => ({ ...tag })),
    ageFactor: draft.ageFactor,
    genderMalePct: draft.genderMalePct,
    durationFactor: draft.durationFactor,
  };
}

function formatConstraintsSummary(constraints: EventConstraints) {
  const foodLabel = formatFoodSelection(
    constraints.foodTypes,
    constraints.foodNotes,
  );
  const activeDietary = constraints.dietary.filter((d) => d.active);
  const dietarySummary = activeDietary
    .map((d) =>
      d.name === "Gluten-Free" ? `${d.count} GF` : `${d.count} ${d.name}`,
    )
    .join(", ");
  const budgetLabel =
    constraints.budget > 0
      ? `$${constraints.budget.toLocaleString()} max`
      : "Budget TBD";
  const timeLabel = constraints.eventTime || "Time TBD";
  return [
    foodLabel || null,
    `${constraints.guestCount} guests`,
    budgetLabel,
    timeLabel,
    dietarySummary || "no dietary notes",
  ]
    .filter(Boolean)
    .join(" · ");
}

type PlanningContextValue = {
  draft: PlanningDraft;
  /** Snapshot saved when the user clicks Proceed — use this on later steps. */
  submittedConstraints: EventConstraints | null;
  /** Full AI-ready payload (constraints + files + labels). */
  aiAgentPayload: AiAgentPayload | null;
  /** Latest agent reply from Proceed. */
  aiAgentReply: AiAgentReply | null;
  setDraft: (updater: (prev: PlanningDraft) => PlanningDraft) => void;
  updateDraft: (partial: Partial<PlanningDraft>) => void;
  /** Commit form state + attached files for the AI agent, then continue. */
  proceedWithConstraints: () => AiAgentPayload;
  setAiAgentReply: (reply: AiAgentReply | null) => void;
  /** Reset form fields and wipe planning keys from localStorage. */
  clearAllData: () => void;
  ageLabel: string;
  durationLabel: string;
  activeDietary: DietaryTag[];
  dietarySummary: string;
  constraintsSummary: string;
};

const PlanningContext = createContext<PlanningContextValue | null>(null);

function loadDraft(): PlanningDraft {
  if (typeof window === "undefined") return defaultDraft;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultDraft;
    return normalizeDraft(JSON.parse(raw) as Partial<PlanningDraft>);
  } catch {
    return defaultDraft;
  }
}

function loadSubmitted(): EventConstraints | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SUBMITTED_KEY);
    if (!raw) return null;
    return normalizeConstraints(JSON.parse(raw) as Partial<EventConstraints>);
  } catch {
    return null;
  }
}

function loadAiPayload(): AiAgentPayload | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(AI_PAYLOAD_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AiAgentPayload;
  } catch {
    return null;
  }
}

function loadAiReply(): AiAgentReply | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(AI_REPLY_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AiAgentReply>;
    return {
      reply: parsed.reply ?? "",
      model: parsed.model ?? "",
      provider: parsed.provider ?? "",
      prompt: parsed.prompt ?? "",
      createdAt: parsed.createdAt ?? new Date().toISOString(),
      pizzaCount:
        typeof parsed.pizzaCount === "number" ? parsed.pizzaCount : null,
      idealPizzaCount:
        typeof parsed.idealPizzaCount === "number"
          ? parsed.idealPizzaCount
          : null,
      itemCount:
        typeof parsed.itemCount === "number"
          ? parsed.itemCount
          : typeof parsed.pizzaCount === "number"
            ? parsed.pizzaCount
            : null,
      idealItemCount:
        typeof parsed.idealItemCount === "number"
          ? parsed.idealItemCount
          : typeof parsed.idealPizzaCount === "number"
            ? parsed.idealPizzaCount
            : null,
      itemUnit:
        typeof parsed.itemUnit === "string" ? parsed.itemUnit : undefined,
      budgetRealistic:
        typeof parsed.budgetRealistic === "boolean"
          ? parsed.budgetRealistic
          : null,
      budgetNote:
        typeof parsed.budgetNote === "string" ? parsed.budgetNote : null,
      pizzerias: Array.isArray(parsed.pizzerias) ? parsed.pizzerias : [],
      source:
        parsed.source === "engine" || parsed.source === "llm"
          ? parsed.source
          : undefined,
      otherVendors: Array.isArray(parsed.otherVendors)
        ? parsed.otherVendors
        : [],
      allergyWarning:
        typeof parsed.allergyWarning === "string"
          ? parsed.allergyWarning
          : null,
      appliedFeedback: Array.isArray(parsed.appliedFeedback)
        ? parsed.appliedFeedback.filter(
            (x): x is string => typeof x === "string",
          )
        : [],
      feedbackHistory: Array.isArray(parsed.feedbackHistory)
        ? parsed.feedbackHistory.filter(
            (x): x is string => typeof x === "string",
          )
        : [],
    };
  } catch {
    return null;
  }
}

export function PlanningProvider({ children }: { children: ReactNode }) {
  const [draft, setDraftState] = useState<PlanningDraft>(defaultDraft);
  const [submittedConstraints, setSubmittedConstraints] =
    useState<EventConstraints | null>(null);
  const [aiAgentPayload, setAiAgentPayload] = useState<AiAgentPayload | null>(
    null,
  );
  const [aiAgentReply, setAiAgentReplyState] = useState<AiAgentReply | null>(
    null,
  );
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setDraftState(loadDraft());
    setSubmittedConstraints(loadSubmitted());
    setAiAgentPayload(loadAiPayload());
    setAiAgentReplyState(loadAiReply());
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(draft));
  }, [draft, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    if (submittedConstraints) {
      window.localStorage.setItem(
        SUBMITTED_KEY,
        JSON.stringify(submittedConstraints),
      );
    }
  }, [submittedConstraints, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    if (aiAgentPayload) {
      window.localStorage.setItem(
        AI_PAYLOAD_KEY,
        JSON.stringify(aiAgentPayload),
      );
    }
  }, [aiAgentPayload, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    if (aiAgentReply) {
      window.localStorage.setItem(AI_REPLY_KEY, JSON.stringify(aiAgentReply));
    } else {
      window.localStorage.removeItem(AI_REPLY_KEY);
    }
  }, [aiAgentReply, hydrated]);

  const setDraft = useCallback(
    (updater: (prev: PlanningDraft) => PlanningDraft) => {
      setDraftState(updater);
    },
    [],
  );

  const updateDraft = useCallback((partial: Partial<PlanningDraft>) => {
    setDraftState((prev) => ({ ...prev, ...partial }));
  }, []);

  const ageLabel =
    AGE_OPTIONS.find((o) => o.value === draft.ageFactor)?.label ??
    AGE_OPTIONS[0].label;
  const durationLabel =
    DURATION_OPTIONS.find((o) => o.value === draft.durationFactor)?.label ??
    DURATION_OPTIONS[0].label;

  const proceedWithConstraints = useCallback(() => {
    const snapshot = pickConstraints(draft);
    const payload: AiAgentPayload = {
      ...snapshot,
      uploadedFiles: [...draft.uploadedFiles],
      uploadedFileSummary: draft.uploadedFileSummary ?? "",
      ageLabel:
        AGE_OPTIONS.find((o) => o.value === draft.ageFactor)?.label ??
        AGE_OPTIONS[0].label,
      durationLabel:
        DURATION_OPTIONS.find((o) => o.value === draft.durationFactor)?.label ??
        DURATION_OPTIONS[0].label,
      submittedAt: new Date().toISOString(),
    };
    setSubmittedConstraints(snapshot);
    setAiAgentPayload(payload);
    window.localStorage.setItem(SUBMITTED_KEY, JSON.stringify(snapshot));
    window.localStorage.setItem(AI_PAYLOAD_KEY, JSON.stringify(payload));
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(draft));
    return payload;
  }, [draft]);

  const setAiAgentReply = useCallback((reply: AiAgentReply | null) => {
    setAiAgentReplyState(reply);
  }, []);

  const clearAllData = useCallback(() => {
    const fresh = createFreshDraft();
    setDraftState(fresh);
    setSubmittedConstraints(null);
    setAiAgentPayload(null);
    setAiAgentReplyState(null);
    window.localStorage.removeItem(STORAGE_KEY);
    window.localStorage.removeItem(SUBMITTED_KEY);
    window.localStorage.removeItem(AI_PAYLOAD_KEY);
    window.localStorage.removeItem(AI_REPLY_KEY);
    // Also clear older draft keys from earlier iterations.
    window.localStorage.removeItem("caterwise-planning-draft");
    window.localStorage.removeItem("caterwise-planning-draft-v2");
    window.localStorage.removeItem("caterwise-planning-draft-v3");
    window.localStorage.removeItem("caterwise-planning-draft-v4");
  }, []);

  const sourceForSummary = submittedConstraints ?? draft;

  const activeDietary = useMemo(
    () => draft.dietary.filter((d) => d.active),
    [draft.dietary],
  );

  const dietarySummary = useMemo(() => {
    const parts = activeDietary.map((d) => {
      if (d.name === "Gluten-Free") return `${d.count} GF`;
      return `${d.count} ${d.name}`;
    });
    return parts.join(", ");
  }, [activeDietary]);

  const constraintsSummary = formatConstraintsSummary(sourceForSummary);

  const value = useMemo(
    () => ({
      draft,
      submittedConstraints,
      aiAgentPayload,
      aiAgentReply,
      setDraft,
      updateDraft,
      proceedWithConstraints,
      setAiAgentReply,
      clearAllData,
      ageLabel,
      durationLabel,
      activeDietary,
      dietarySummary,
      constraintsSummary,
    }),
    [
      draft,
      submittedConstraints,
      aiAgentPayload,
      aiAgentReply,
      setDraft,
      updateDraft,
      proceedWithConstraints,
      setAiAgentReply,
      clearAllData,
      ageLabel,
      durationLabel,
      activeDietary,
      dietarySummary,
      constraintsSummary,
    ],
  );

  return (
    <PlanningContext.Provider value={value}>
      {children}
    </PlanningContext.Provider>
  );
}

export function usePlanning() {
  const ctx = useContext(PlanningContext);
  if (!ctx) {
    throw new Error("usePlanning must be used within PlanningProvider");
  }
  return ctx;
}
