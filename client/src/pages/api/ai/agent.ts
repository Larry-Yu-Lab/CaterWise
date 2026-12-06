import type { NextApiRequest, NextApiResponse } from "next";

import type { EventConstraints } from "@/context/PlanningContext";
import { runPlanningEngine } from "@/lib/engine/planner";
import { formatFoodSelection } from "@/lib/engine/vendors";

type AiSettingsBody = {
  deployment?: string;
  provider?: string;
  baseUrl?: string;
  apiKey?: string;
  model?: string;
};

type AgentBody = {
  settings?: AiSettingsBody;
  context?: unknown;
  prompt?: string;
  feedback?: string;
  feedbackHistory?: string[];
  previousReply?: string;
};

type Ok = { ok: true; reply: string; model: string; provider: string };
type Fail = { ok: false; error: string };

const DEFAULT_PROMPT =
  "Analyse the event details and recommend 2 local caterers matching the requested food.";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<Ok | Fail>,
) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  const body = (req.body ?? {}) as AgentBody;
  const settings = body.settings ?? {};
  const provider = (settings.provider ?? "openai").trim();
  const model = (settings.model ?? "").trim();
  const deployment = (settings.deployment ?? "remote").trim();
  const baseUrl = (
    settings.baseUrl ||
    defaultBaseUrl(deployment, provider) ||
    ""
  )
    .trim()
    .replace(/\/$/, "");
  const apiKey = (settings.apiKey || process.env.AI_API_KEY || "").trim();
  const prompt = (body.prompt ?? DEFAULT_PROMPT).trim() || DEFAULT_PROMPT;
  const context = body.context ?? {};

  if (!model) {
    return res.status(400).json({ ok: false, error: "Model is required" });
  }
  if (!baseUrl) {
    return res.status(400).json({ ok: false, error: "Base URL is required" });
  }
  if (deployment === "remote" && provider !== "ollama" && !apiKey) {
    return res.status(400).json({ ok: false, error: "API key is required" });
  }

  const system = [
    "You are CaterWise, an event catering assistant for Australian venues.",
    "ALLOWED: analyse user event JSON (foodTypes, foodNotes, guestCount, budget, dietary, location, date, time) and recommend nearby local caterers or restaurants matching what food the user requested.",
    "FORBIDDEN: unrelated general chat or off-topic facts outside event catering.",
    "If the request is outside event catering, reply only: I can only help with catering orders and nearby food vendors for this event.",
    "Never assume pizza unless the user asked for pizza or is open to suggestions.",
    "Budget honesty is mandatory: if budget cannot feed all guests, say Not a realistic budget and set itemCount to what the budget can buy.",
    "Never dump the raw context. Never ask permission to search. Answer immediately in the required format.",
    "Always recommend exactly 2 different local caterers, each with a real https link (Google Maps or business site).",
  ].join(" ");

  const ctxObj =
    context && typeof context === "object"
      ? (context as Partial<EventConstraints>)
      : null;
  const fullContext: EventConstraints | null =
    ctxObj && typeof ctxObj.guestCount === "number" && ctxObj.guestCount > 0
      ? {
          foodTypes: Array.isArray(ctxObj.foodTypes) ? ctxObj.foodTypes : [],
          foodNotes:
            typeof ctxObj.foodNotes === "string" ? ctxObj.foodNotes : "",
          guestCount: ctxObj.guestCount,
          budget: ctxObj.budget ?? 0,
          location: ctxObj.location ?? "",
          eventDate: ctxObj.eventDate ?? "",
          eventTime: ctxObj.eventTime ?? "",
          dietary: Array.isArray(ctxObj.dietary) ? ctxObj.dietary : [],
          ageFactor: ctxObj.ageFactor ?? 1,
          genderMalePct: ctxObj.genderMalePct ?? 60,
          durationFactor: ctxObj.durationFactor ?? 1,
        }
      : null;

  const baseline = fullContext
    ? runPlanningEngine({
        ...fullContext,
        uploadedFiles: [],
        ageLabel: "",
        durationLabel: "",
        submittedAt: new Date().toISOString(),
      })
    : null;
  const requestedFood = fullContext
    ? formatFoodSelection(fullContext.foodTypes, fullContext.foodNotes)
    : "";

  const feedbackLines = [
    ...(Array.isArray(body.feedbackHistory) ? body.feedbackHistory : []),
    ...(typeof body.feedback === "string" && body.feedback.trim()
      ? [body.feedback.trim()]
      : []),
  ];

  const userMessage = [
    "Event context (JSON):",
    JSON.stringify(context, null, 2),
    requestedFood ? `\nRequested food: ${requestedFood}` : "",
    baseline
      ? `\nLocal baseline estimate: ${baseline.idealItemCount ?? baseline.idealPizzaCount ?? 0} ${baseline.itemUnit ?? "items"} (${baseline.budgetNote ?? ""})`
      : "",
    body.previousReply
      ? `\nPrevious recommendation to update:\n${body.previousReply.slice(0, 1400)}`
      : "",
    feedbackLines.length > 0
      ? `\nHuman feedback to apply:\n${feedbackLines.map((f, i) => `${i + 1}. ${f}`).join("\n")}`
      : "",
    "",
    "User request:",
    prompt,
  ]
    .filter(Boolean)
    .join("\n");

  try {
    const reply = await callProvider({
      provider,
      baseUrl,
      apiKey,
      model,
      system,
      userMessage,
    });
    return res.status(200).json({ ok: true, reply, model, provider });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Agent call failed";
    return res.status(200).json({ ok: false, error: message });
  }
}

function defaultBaseUrl(deployment: string, provider: string): string {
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

async function callProvider(args: {
  provider: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  system: string;
  userMessage: string;
}): Promise<string> {
  const { provider, baseUrl, apiKey, model, system, userMessage } = args;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 60000);

  try {
    if (provider === "ollama") {
      const response = await fetch(`${baseUrl}/api/chat`, {
        method: "POST",
        signal: ctrl.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          stream: false,
          messages: [
            { role: "system", content: system },
            { role: "user", content: userMessage },
          ],
        }),
      });
      if (!response.ok) {
        throw new Error(
          `Ollama ${response.status}: ${(await response.text()).slice(0, 240)}`,
        );
      }
      const data = (await response.json()) as {
        message?: { content?: string };
      };
      const text = data.message?.content?.trim();
      if (!text) throw new Error("Ollama returned an empty reply");
      return text;
    }

    if (provider === "anthropic") {
      const response = await fetch(`${baseUrl}/v1/messages`, {
        method: "POST",
        signal: ctrl.signal,
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model,
          max_tokens: 1200,
          system,
          messages: [{ role: "user", content: userMessage }],
        }),
      });
      if (!response.ok) {
        throw new Error(
          `Anthropic ${response.status}: ${(await response.text()).slice(0, 240)}`,
        );
      }
      const data = (await response.json()) as {
        content?: { type?: string; text?: string }[];
      };
      const text = data.content
        ?.filter((c) => c.type === "text")
        .map((c) => c.text ?? "")
        .join("\n")
        .trim();
      if (!text) throw new Error("Anthropic returned an empty reply");
      return text;
    }

    if (provider === "gemini") {
      const url = `${baseUrl}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const response = await fetch(url, {
        method: "POST",
        signal: ctrl.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [{ text: `${system}\n\n${userMessage}` }],
            },
          ],
        }),
      });
      if (!response.ok) {
        throw new Error(
          `Gemini ${response.status}: ${(await response.text()).slice(0, 240)}`,
        );
      }
      const data = (await response.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
      };
      const text = data.candidates?.[0]?.content?.parts
        ?.map((p) => p.text ?? "")
        .join("")
        .trim();
      if (!text) throw new Error("Gemini returned an empty reply");
      return text;
    }

    // OpenAI + OpenAI-compatible
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      signal: ctrl.signal,
      headers: {
        "Content-Type": "application/json",
        ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: system },
          { role: "user", content: userMessage },
        ],
      }),
    });
    if (!response.ok) {
      throw new Error(
        `Provider ${response.status}: ${(await response.text()).slice(0, 240)}`,
      );
    }
    const data = (await response.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const text = data.choices?.[0]?.message?.content?.trim();
    if (!text) throw new Error("Provider returned an empty reply");
    return text;
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error("Agent request timed out");
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
