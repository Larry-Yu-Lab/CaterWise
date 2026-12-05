import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

export type AiDeployment = "local" | "remote";

export type AiProviderId =
  "ollama" | "openai" | "anthropic" | "gemini" | "openai-compatible";

export type AiSettings = {
  deployment: AiDeployment;
  provider: AiProviderId;
  baseUrl: string;
  apiKey: string;
  model: string;
};

/** Legacy key — removed; AI config comes from .env for MVP. */
const LEGACY_STORAGE_KEY = "caterwise-ai-settings-v1";

/** Empty starter — examples live in placeholders, not field values. */
const DEFAULT_SETTINGS: AiSettings = {
  deployment: "remote",
  provider: "openai",
  baseUrl: "",
  apiKey: "",
  model: "",
};

const KNOWN_PROVIDERS: AiProviderId[] = [
  "ollama",
  "openai",
  "anthropic",
  "gemini",
  "openai-compatible",
];

export function defaultBaseUrl(
  deployment: AiDeployment,
  provider: AiProviderId,
): string {
  if (deployment === "local") {
    return provider === "ollama"
      ? "http://127.0.0.1:11434"
      : "http://127.0.0.1:8000/v1";
  }
  switch (provider) {
    case "openai":
      return "https://api.openai.com/v1";
    case "anthropic":
      return "https://api.anthropic.com";
    case "gemini":
      return "https://generativelanguage.googleapis.com/v1beta";
    default:
      return "";
  }
}

export function defaultModel(
  deployment: AiDeployment,
  provider: AiProviderId,
): string {
  if (deployment === "local") {
    return provider === "ollama" ? "llama3.2" : "local-model";
  }
  switch (provider) {
    case "openai":
      return "gpt-4o-mini";
    case "anthropic":
      return "claude-3-5-haiku-latest";
    case "gemini":
      return "gemini-2.0-flash";
    default:
      return "";
  }
}

export function apiKeyPlaceholder(provider: AiProviderId): string {
  switch (provider) {
    case "anthropic":
      return "sk-ant-...";
    case "gemini":
      return "AIza...";
    default:
      return "sk-...";
  }
}

function inferProvider(raw: string): AiProviderId | null {
  const v = raw.trim().toLowerCase();
  if (!v) return null;
  if (KNOWN_PROVIDERS.includes(v as AiProviderId)) return v as AiProviderId;
  if (v === "google" || v.startsWith("gemini")) return "gemini";
  if (v === "claude" || v.startsWith("claude")) return "anthropic";
  if (
    v === "chatgpt" ||
    v === "gpt" ||
    v.startsWith("gpt-") ||
    v.startsWith("o1") ||
    v.startsWith("o3")
  )
    return "openai";
  if (v.startsWith("llama") || v.startsWith("mistral") || v.startsWith("qwen"))
    return "ollama";
  return null;
}

function looksLikeModelId(raw: string): boolean {
  const v = raw.trim().toLowerCase();
  return (
    v.includes("/") ||
    v.startsWith("gpt-") ||
    v.startsWith("o1") ||
    v.startsWith("o3") ||
    v.startsWith("claude") ||
    v.startsWith("gemini") ||
    v.startsWith("llama") ||
    v.startsWith("mistral") ||
    v.startsWith("qwen")
  );
}

/** Build settings from AI_NAME + AI_API_KEY in .env (via next.config env). */
export function settingsFromEnv(): AiSettings | null {
  const name = (process.env.AI_NAME ?? "").trim();
  const apiKey = (process.env.AI_API_KEY ?? "").trim();
  if (!name && !apiKey) return null;

  const asProvider = inferProvider(name);
  const nameIsModel = Boolean(name) && looksLikeModelId(name);

  let provider: AiProviderId;
  if (asProvider && !nameIsModel) {
    provider = asProvider;
  } else if (nameIsModel && asProvider) {
    provider = asProvider;
  } else if (nameIsModel) {
    provider = "openai-compatible";
  } else {
    provider = apiKey ? "openai" : "ollama";
  }

  const deployment: AiDeployment = provider === "ollama" ? "local" : "remote";
  const model = nameIsModel ? name : defaultModel(deployment, provider);

  return {
    deployment,
    provider,
    baseUrl: defaultBaseUrl(deployment, provider),
    apiKey: deployment === "local" ? "" : apiKey,
    model,
  };
}

export function isAiConfigured(settings: AiSettings): boolean {
  if (!settings.model.trim()) return false;

  if (settings.deployment === "local") {
    return settings.baseUrl.trim().length > 0;
  }

  if (!settings.apiKey.trim()) return false;

  if (settings.provider === "openai-compatible") {
    return settings.baseUrl.trim().length > 0;
  }

  return (
    settings.baseUrl.trim().length > 0 ||
    defaultBaseUrl("remote", settings.provider).length > 0
  );
}

export type AiConnectionTestResult =
  { ok: true; detail: string } | { ok: false; error: string };

export async function testAiConnection(
  settings: AiSettings,
): Promise<AiConnectionTestResult> {
  const response = await fetch("/api/ai/test-connection", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(settings),
  });
  const data = (await response.json()) as AiConnectionTestResult;
  return data;
}

type AiSettingsContextValue = {
  settings: AiSettings;
  connected: boolean;
  fromEnv: boolean;
  verifying: boolean;
  updateSettings: (partial: Partial<AiSettings>) => void;
  /**
   * Apply settings for this session only after a live provider probe succeeds.
   * Form defaults alone never turn the badge green.
   */
  applyAndVerify: (next?: AiSettings) => Promise<AiConnectionTestResult>;
  resetToEnv: () => void;
  defaultBaseUrl: typeof defaultBaseUrl;
  defaultModel: typeof defaultModel;
};

const AiSettingsContext = createContext<AiSettingsContextValue | null>(null);

export function AiSettingsProvider({ children }: { children: ReactNode }) {
  const envSettings = useMemo(() => settingsFromEnv(), []);
  const [settings, setSettings] = useState<AiSettings>(
    () => envSettings ?? DEFAULT_SETTINGS,
  );
  const [hydrated, setHydrated] = useState(false);
  /** True only after a successful live probe (env boot or Apply). */
  const [verified, setVerified] = useState(false);
  const [verifying, setVerifying] = useState(false);

  useEffect(() => {
    // Drop any previous MVP key that lived in localStorage.
    try {
      window.localStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch {
      // ignore
    }
    setSettings(envSettings ?? DEFAULT_SETTINGS);
    setVerified(false);
    setHydrated(true);
  }, [envSettings]);

  // If .env looks complete, probe once — green only when the provider answers.
  useEffect(() => {
    if (!hydrated || !envSettings || !isAiConfigured(envSettings)) return;

    let cancelled = false;
    setVerifying(true);
    void testAiConnection(envSettings)
      .then((result) => {
        if (cancelled) return;
        setVerified(result.ok);
      })
      .finally(() => {
        if (!cancelled) setVerifying(false);
      });

    return () => {
      cancelled = true;
    };
  }, [hydrated, envSettings]);

  const updateSettings = useCallback((partial: Partial<AiSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...partial };
      if (partial.deployment || partial.provider) {
        // Clear connection fields; UI shows examples as placeholders only.
        if (partial.baseUrl === undefined) next.baseUrl = "";
        if (partial.model === undefined) next.model = "";
        if (partial.deployment === "local") next.apiKey = "";
      }
      return next;
    });
    setVerified(false);
  }, []);

  const applyAndVerify = useCallback(
    async (next?: AiSettings): Promise<AiConnectionTestResult> => {
      const toApply = next ?? settings;
      setSettings(toApply);
      setVerified(false);
      setVerifying(true);
      try {
        const result = await testAiConnection(toApply);
        setVerified(result.ok);
        return result;
      } finally {
        setVerifying(false);
      }
    },
    [settings],
  );

  const resetToEnv = useCallback(() => {
    setSettings(envSettings ?? DEFAULT_SETTINGS);
    setVerified(false);
  }, [envSettings]);

  const fromEnv = Boolean(envSettings && isAiConfigured(envSettings));
  // Green only after a successful live connection test.
  const connected = hydrated && verified && isAiConfigured(settings);

  const value = useMemo(
    () => ({
      settings,
      connected,
      fromEnv,
      verifying,
      updateSettings,
      applyAndVerify,
      resetToEnv,
      defaultBaseUrl,
      defaultModel,
    }),
    [
      settings,
      connected,
      fromEnv,
      verifying,
      updateSettings,
      applyAndVerify,
      resetToEnv,
    ],
  );

  return (
    <AiSettingsContext.Provider value={value}>
      {children}
    </AiSettingsContext.Provider>
  );
}

export function useAiSettings() {
  const ctx = useContext(AiSettingsContext);
  if (!ctx) {
    throw new Error("useAiSettings must be used within AiSettingsProvider");
  }
  return ctx;
}
