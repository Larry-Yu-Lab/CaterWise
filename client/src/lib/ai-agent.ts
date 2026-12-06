import type { AiSettings } from "@/context/AiSettingsContext";
import type {
  AiAgentPayload,
  AiAgentReply,
  AiPizzeriaOption,
} from "@/context/PlanningContext";

export const PROCEED_AGENT_PROMPT = [
  "STRICT SCOPE: you may ONLY:",
  "1) Analyse the user-provided event context (requested foodTypes, foodNotes, guests, dietary, age, duration, budget, venue address, attached file names).",
  "2) Research / recommend local Australian caterers or restaurants near that venue matching the requested foodTypes / foodNotes.",
  "3) Use findings from that vendor research.",
  "",
  'You MUST refuse any other subject. If asked about anything else, reply only: "I can only help with catering orders and nearby food vendors for this event."',
  "",
  "Task:",
  "1) Respect the user's selected foodTypes / foodNotes (do NOT assume pizza unless pizza was requested).",
  "2) Estimate ideal item quantity and appropriate unit (e.g. platters, bowls, boxes, packs, or pizzas) to feed all guests.",
  "3) Estimate a realistic AUD cost for that ideal order near the venue.",
  "4) Compare against the user's budget:",
  "   - If budget is too low to feed all guests: say the budget is NOT realistic for this guest count.",
  "   - Set itemCount to how many units that budget can actually buy (not the ideal headcount amount).",
  "   - Do NOT pretend a tiny count feeds everyone.",
  "   - If budget is enough: itemCount = ideal count for guests.",
  "5) Recommend exactly 2 different real local caterers or restaurants near the venue matching the requested food.",
  "6) For each vendor, estimate total AUD cost for itemCount, and ETA minutes if known.",
  "",
  "Respond in this exact structure and nothing else:",
  "Budget check: realistic | not realistic",
  "Item unit: <platters|bowls|boxes|packs|pizzas|items>",
  "Ideal quantity: <number>",
  "Order quantity: <number>",
  'Budget note: <If not realistic: "Not a realistic budget for <N> guests. For this budget you can buy <M> <unit>." If realistic: "Budget covers the recommended order.">',
  "",
  "Option 1:",
  "- Name: ...",
  "- Cuisine: ...",
  "- Address: ...",
  "- Why it fits: ...",
  "- Estimated cost AUD: <number>",
  "- ETA minutes: <number>",
  "- Link: <https://...>",
  "",
  "Option 2:",
  "- Name: ...",
  "- Cuisine: ...",
  "- Address: ...",
  "- Why it fits: ...",
  "- Estimated cost AUD: <number>",
  "- ETA minutes: <number>",
  "- Link: <https://...>",
  "",
  "Then append a JSON block exactly like:",
  "```json",
  '{"budgetRealistic":false,"itemUnit":"items","idealItemCount":0,"itemCount":0,"budgetNote":"","pizzerias":[{"name":"","cuisine":"","address":"","why":"","link":"","estimatedCostAud":0,"etaMinutes":0},{"name":"","cuisine":"","address":"","why":"","link":"","estimatedCostAud":0,"etaMinutes":0}]}',
  "```",
  "",
  "Rules:",
  "- Do NOT restate the full context.",
  "- Do NOT ask permission to search. Answer now.",
  "- Do NOT discuss non-catering topics.",
  "- Never recommend a quantity that implies the budget feeds everyone when it cannot.",
  "- Exactly 2 vendors. Each must have an https link.",
].join("\n");

export type AgentCallResult =
  { ok: true; reply: AiAgentReply } | { ok: false; error: string };

function asNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const n = Number(value.replace(/[^0-9.-]/g, ""));
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function normalizeVendor(
  raw: Partial<AiPizzeriaOption> & { whyFits?: string },
  index: number,
  fallbackUnit?: string,
): AiPizzeriaOption | null {
  const name = (raw.name ?? "").trim();
  if (!name) return null;
  return {
    id: `ai-vendor-${index + 1}`,
    name,
    cuisine: (raw.cuisine ?? "").trim() || undefined,
    unitLabel: (raw.unitLabel ?? fallbackUnit ?? "").trim() || undefined,
    address: (raw.address ?? "").trim(),
    why: (raw.why ?? raw.whyFits ?? "").trim(),
    link: (raw.link ?? "").trim(),
    estimatedCostAud: asNumber(raw.estimatedCostAud),
    etaMinutes: asNumber(raw.etaMinutes),
  };
}

type ParsedAgentFields = {
  pizzaCount: number | null;
  idealPizzaCount: number | null;
  itemCount: number | null;
  idealItemCount: number | null;
  itemUnit?: string;
  budgetRealistic: boolean | null;
  budgetNote: string | null;
  pizzerias: AiPizzeriaOption[];
};

function parseJsonBlock(text: string): ParsedAgentFields | null {
  const match =
    text.match(/```json\s*([\s\S]*?)```/i) ??
    text.match(/(\{[\s\S]*"(?:pizzerias|vendors|options)"[\s\S]*\})/);
  if (!match) return null;
  try {
    const data = JSON.parse(match[1]) as {
      pizzaCount?: unknown;
      idealPizzaCount?: unknown;
      itemCount?: unknown;
      idealItemCount?: unknown;
      itemUnit?: unknown;
      budgetRealistic?: unknown;
      budgetNote?: unknown;
      pizzerias?: unknown[];
      vendors?: unknown[];
      options?: unknown[];
    };
    const itemUnit =
      typeof data.itemUnit === "string" && data.itemUnit.trim()
        ? data.itemUnit.trim().toLowerCase()
        : undefined;
    const rawList = data.pizzerias ?? data.vendors ?? data.options ?? [];
    const pizzerias = rawList
      .map((item, i) =>
        normalizeVendor(
          (item ?? {}) as Partial<AiPizzeriaOption> & { whyFits?: string },
          i,
          itemUnit,
        ),
      )
      .filter((p): p is AiPizzeriaOption => Boolean(p))
      .slice(0, 2);
    const itemCount = asNumber(data.itemCount ?? data.pizzaCount);
    const idealItemCount = asNumber(
      data.idealItemCount ?? data.idealPizzaCount,
    );
    return {
      pizzaCount: itemCount,
      idealPizzaCount: idealItemCount,
      itemCount,
      idealItemCount,
      itemUnit,
      budgetRealistic:
        typeof data.budgetRealistic === "boolean" ? data.budgetRealistic : null,
      budgetNote:
        typeof data.budgetNote === "string" ? data.budgetNote.trim() : null,
      pizzerias,
    };
  } catch {
    return null;
  }
}

function parseMarkdownFallback(text: string): ParsedAgentFields {
  const qtyMatch =
    text.match(/Order quantity(?:\s*\([^)]+\))?\s*:\s*([0-9]+)/i) ??
    text.match(/Number of pizza:\s*([0-9]+)/i);
  const itemCount = qtyMatch ? Number(qtyMatch[1]) : null;
  const idealMatch =
    text.match(/Ideal quantity(?:\s*\([^)]+\))?\s*:\s*([0-9]+)/i) ??
    text.match(/Ideal pizzas for guests:\s*([0-9]+)/i);
  const idealItemCount = idealMatch ? Number(idealMatch[1]) : null;
  const unitMatch = text.match(/Item unit:\s*([a-z]+)/i);
  const itemUnit = unitMatch?.[1]?.trim().toLowerCase();
  const budgetCheck = text.match(/Budget check:\s*(realistic|not realistic)/i);
  const budgetRealistic = budgetCheck
    ? budgetCheck[1].toLowerCase() === "realistic"
    : null;
  const noteMatch = text.match(/Budget note:\s*(.+)/i);
  const budgetNote = noteMatch?.[1]?.trim() ?? null;

  const blocks = [
    ...text.matchAll(
      /(?:Option|Pizzeria)\s*([12])\s*:\s*([\s\S]*?)(?=(?:Option|Pizzeria)\s*[12]\s*:|```|$)/gi,
    ),
  ];

  const pizzerias: AiPizzeriaOption[] = [];
  for (const block of blocks) {
    const index = Number(block[1]) - 1;
    const body = block[2] ?? "";
    const field = (label: string) => {
      const m = body.match(new RegExp(`-\\s*${label}\\s*:\\s*(.+)`, "i"));
      return (m?.[1] ?? "").replace(/[<>]/g, "").trim();
    };
    const option = normalizeVendor(
      {
        name: field("Name"),
        cuisine: field("Cuisine"),
        address: field("Address"),
        why: field("Why it fits"),
        link: field("Link"),
        estimatedCostAud: asNumber(field("Estimated cost AUD")),
        etaMinutes: asNumber(field("ETA minutes")),
      },
      index,
      itemUnit,
    );
    if (option) pizzerias.push(option);
  }

  return {
    pizzaCount: itemCount,
    idealPizzaCount: idealItemCount,
    itemCount,
    idealItemCount,
    itemUnit,
    budgetRealistic,
    budgetNote,
    pizzerias: pizzerias.slice(0, 2),
  };
}

export function parseAiAgentReply(text: string): ParsedAgentFields {
  const fromJson = parseJsonBlock(text);
  if (fromJson && fromJson.pizzerias.length > 0) {
    return fromJson;
  }
  return parseMarkdownFallback(text);
}

/** Human-readable reply without the trailing machine JSON block. */
export function displayAiReply(text: string): string {
  return text
    .replace(/```json\s*[\s\S]*?```/gi, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export async function callAiAgent(args: {
  settings: AiSettings;
  context: AiAgentPayload;
  prompt?: string;
  feedback?: string;
  feedbackHistory?: string[];
  previousReply?: AiAgentReply | null;
}): Promise<AgentCallResult> {
  const prompt = args.prompt ?? PROCEED_AGENT_PROMPT;
  const allFeedback = [
    ...(args.feedbackHistory ?? []),
    ...(args.feedback?.trim() ? [args.feedback.trim()] : []),
  ];
  const response = await fetch("/api/ai/agent", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      settings: args.settings,
      context: args.context,
      prompt,
      feedback: args.feedback,
      feedbackHistory: args.feedbackHistory,
      previousReply: args.previousReply?.reply,
    }),
  });

  const data = (await response.json()) as
    | { ok: true; reply: string; model: string; provider: string }
    | { ok: false; error: string };

  if (!data.ok) {
    return { ok: false, error: data.error };
  }

  const parsed = parseAiAgentReply(data.reply);

  return {
    ok: true,
    reply: {
      reply: data.reply,
      model: data.model,
      provider: data.provider,
      prompt,
      createdAt: new Date().toISOString(),
      pizzaCount: parsed.pizzaCount,
      idealPizzaCount: parsed.idealPizzaCount,
      itemCount: parsed.itemCount,
      idealItemCount: parsed.idealItemCount,
      itemUnit: parsed.itemUnit,
      budgetRealistic: parsed.budgetRealistic,
      budgetNote: parsed.budgetNote,
      pizzerias: parsed.pizzerias.map((p) => ({ ...p, dataStatus: "ai" })),
      source: "llm",
      appliedFeedback: args.feedback?.trim()
        ? [`Applied: "${args.feedback.trim()}"`]
        : [],
      feedbackHistory: allFeedback,
    },
  };
}

export async function callPlanningEngine(
  context: AiAgentPayload,
  options?: {
    feedback?: string;
    feedbackHistory?: string[];
    previousReply?: AiAgentReply | null;
  },
): Promise<AgentCallResult> {
  const response = await fetch("/api/plan/recommend", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      context,
      feedback: options?.feedback,
      feedbackHistory: options?.feedbackHistory,
      previousReply: options?.previousReply,
    }),
  });

  const data = (await response.json()) as
    { ok: true; reply: AiAgentReply } | { ok: false; error: string };

  if (!data.ok) {
    return { ok: false, error: data.error };
  }

  return { ok: true, reply: data.reply };
}
