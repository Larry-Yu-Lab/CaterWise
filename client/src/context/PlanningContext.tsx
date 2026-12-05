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

/** Form fields from Guest Count through Event Duration. */
export type EventConstraints = {
  guestCount: number;
  budget: number;
  location: string;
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
};

const STORAGE_KEY = "caterwise-planning-draft-v4";
const SUBMITTED_KEY = "caterwise-submitted-constraints-v1";

const defaultConstraints: EventConstraints = {
  guestCount: 75,
  budget: 0,
  location: "",
  eventDate: "",
  eventTime: "",
  dietary: DEFAULT_DIETARY,
  ageFactor: AGE_OPTIONS[0].value,
  genderMalePct: 60,
  durationFactor: DURATION_OPTIONS[0].value,
};

const defaultDraft: PlanningDraft = {
  ...defaultConstraints,
  selectedVendorId: "swan-river",
  selectedVendorLabel: "Swan River Kitchen & Co. (Option A)",
  uploadedFiles: [],
};

function normalizeConstraints(
  raw: Partial<EventConstraints>,
): EventConstraints {
  const merged = { ...defaultConstraints, ...raw };
  if (merged.eventDate && !/^\d{4}-\d{2}-\d{2}$/.test(merged.eventDate)) {
    merged.eventDate = "";
  }
  if (merged.eventTime && !/^\d{2}:\d{2}$/.test(merged.eventTime)) {
    merged.eventTime = "";
  }
  if (!Array.isArray(merged.dietary)) {
    merged.dietary = DEFAULT_DIETARY;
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
    guestCount: draft.guestCount,
    budget: draft.budget,
    location: draft.location,
    eventDate: draft.eventDate,
    eventTime: draft.eventTime,
    dietary: draft.dietary.map((tag) => ({ ...tag })),
    ageFactor: draft.ageFactor,
    genderMalePct: draft.genderMalePct,
    durationFactor: draft.durationFactor,
  };
}

function formatConstraintsSummary(constraints: EventConstraints) {
  const activeDietary = constraints.dietary.filter((d) => d.active);
  const dietarySummary = activeDietary
    .map((d) =>
      d.name === "Gluten-Free" ? `${d.count} GF` : `${d.count} ${d.name}`,
    )
    .join(", ");
  const budgetLabel =
    constraints.budget > 0
      ? `$${constraints.budget.toLocaleString()} Max`
      : "Budget TBD";
  const timeLabel = constraints.eventTime || "Time TBD";
  return `${constraints.guestCount} Guests • ${budgetLabel} • ${timeLabel} Delivery • ${dietarySummary || "No dietary tags"}`;
}

type PlanningContextValue = {
  draft: PlanningDraft;
  /** Snapshot saved when the user clicks Proceed — use this on later steps. */
  submittedConstraints: EventConstraints | null;
  setDraft: (updater: (prev: PlanningDraft) => PlanningDraft) => void;
  updateDraft: (partial: Partial<PlanningDraft>) => void;
  /** Commit Guest Count → Event Duration into submittedConstraints. */
  proceedWithConstraints: () => EventConstraints;
  draftSavedVisible: boolean;
  saveDraft: () => void;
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

export function PlanningProvider({ children }: { children: ReactNode }) {
  const [draft, setDraftState] = useState<PlanningDraft>(defaultDraft);
  const [submittedConstraints, setSubmittedConstraints] =
    useState<EventConstraints | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [draftSavedVisible, setDraftSavedVisible] = useState(false);

  useEffect(() => {
    setDraftState(loadDraft());
    setSubmittedConstraints(loadSubmitted());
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

  const setDraft = useCallback(
    (updater: (prev: PlanningDraft) => PlanningDraft) => {
      setDraftState(updater);
    },
    [],
  );

  const updateDraft = useCallback((partial: Partial<PlanningDraft>) => {
    setDraftState((prev) => ({ ...prev, ...partial }));
  }, []);

  const saveDraft = useCallback(() => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(draft));
    setDraftSavedVisible(true);
    window.setTimeout(() => setDraftSavedVisible(false), 2500);
  }, [draft]);

  const proceedWithConstraints = useCallback(() => {
    const snapshot = pickConstraints(draft);
    setSubmittedConstraints(snapshot);
    window.localStorage.setItem(SUBMITTED_KEY, JSON.stringify(snapshot));
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(draft));
    return snapshot;
  }, [draft]);

  const sourceForSummary = submittedConstraints ?? draft;

  const ageLabel =
    AGE_OPTIONS.find((o) => o.value === draft.ageFactor)?.label ??
    AGE_OPTIONS[0].label;
  const durationLabel =
    DURATION_OPTIONS.find((o) => o.value === draft.durationFactor)?.label ??
    DURATION_OPTIONS[0].label;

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
      setDraft,
      updateDraft,
      proceedWithConstraints,
      draftSavedVisible,
      saveDraft,
      ageLabel,
      durationLabel,
      activeDietary,
      dietarySummary,
      constraintsSummary,
    }),
    [
      draft,
      submittedConstraints,
      setDraft,
      updateDraft,
      proceedWithConstraints,
      draftSavedVisible,
      saveDraft,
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
