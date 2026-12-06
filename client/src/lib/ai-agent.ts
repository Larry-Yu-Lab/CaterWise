import type { AiSettings } from "@/context/AiSettingsContext";
import type {
  AiAgentPayload,
  AiAgentReply,
  AiPizzeriaOption,
} from "@/context/PlanningContext";

export const PROCEED_AGENT_PROMPT = [
  "STRICT SCOPE — you may ONLY:",
  "1) Analyse the user-provided event context for pizza catering (guests, dietary, age, duration, budget, venue address, attached file names).",
  "2) Research / recommend pizzerias near that venue.",
  "3) Use findings from that pizzeria research.",
  "",
  'You MUST refuse any other subject. If asked about anything else, reply only: "I can only help with pizza orders and nearby pizzerias for this event."',
  "",
  "Task:",
  "1) Estimate ideal pizzas to feed all guests (assume ~3 guests per large pizza unless dietary/age/duration suggests otherwise).",
  "2) Estimate a realistic AUD cost for that ideal order near the venue (typical Perth large pizza ~$15–$25).",
  "3) Compare against the user's budget:",
  "   - If budget is too low to feed all guests: say the budget is NOT realistic for this guest count.",
  "   - Set Number of pizza to how many pizzas that budget can actually buy (not the ideal headcount amount).",
  "   - Do NOT pretend a tiny count feeds everyone.",
  "   - If budget is enough: Number of pizza = ideal count for guests.",
  "4) Recommend exactly 2 different real pizzerias near the venue for comparison.",
  "5) For each pizzeria, estimate total AUD cost for the Number of pizza value, and ETA minutes if known.",
  "",
  "Respond in this exact structure and nothing else:",
  "Budget check: realistic | not realistic",
  "Ideal pizzas for guests: <number>",
  "Number of pizza: <number>",
  'Budget note: <If not realistic: "Not a realistic budget for <N> guests. For this budget you can buy <M> pizzas." If realistic: "Budget can cover the ideal pizza count.">',
  "",
  "Pizzeria 1:",
  "- Name: ...",
  "- Address: ...",
  "- Why it fits: ...",
  "- Estimated cost AUD: <number>",
  "- ETA minutes: <number>",
  "- Link: <https://...>",
  "",
  "Pizzeria 2:",
  "- Name: ...",
  "- Address: ...",
  "- Why it fits: ...",
  "- Estimated cost AUD: <number>",
  "- ETA minutes: <number>",
  "- Link: <https://...>",
  "",
  "Then append a JSON block exactly like:",
  "```json",
  '{"budgetRealistic":false,"idealPizzaCount":0,"pizzaCount":0,"budgetNote":"","pizzerias":[{"name":"","address":"","why":"","link":"","estimatedCostAud":0,"etaMinutes":0},{"name":"","address":"","why":"","link":"","estimatedCostAud":0,"etaMinutes":0}]}',
  "```",
  "",
  "Rules:",
  "- Do NOT restate the full context.",
  "- Do NOT ask permission to search — answer now.",
  "- Do NOT discuss non-pizza topics.",
  "- Never recommend a pizza count that implies the budget feeds everyone when it cannot.",
  "- Exactly 2 pizzerias. Each must have an https link.",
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

function normalizePizzeria(
  raw: Partial<AiPizzeriaOption> & { whyFits?: string },
  index: number,
): AiPizzeriaOption | null {
  const name = (raw.name ?? "").trim();
  if (!name) return null;
  return {
    id: `ai-pizzeria-${index + 1}`,
    name,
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
  budgetRealistic: boolean | null;
  budgetNote: string | null;
  pizzerias: AiPizzeriaOption[];
};

function parseJsonBlock(text: string): ParsedAgentFields | null {
  const match =
    text.match(/```json\s*([\s\S]*?)```/i) ??
    text.match(/(\{[\s\S]*"pizzerias"[\s\S]*\})/);
  if (!match) return null;
  try {
    const data = JSON.parse(match[1]) as {
      pizzaCount?: unknown;
      idealPizzaCount?: unknown;
      budgetRealistic?: unknown;
      budgetNote?: unknown;
      pizzerias?: unknown[];
    };
    const pizzerias = (data.pizzerias ?? [])
      .map((item, i) =>
        normalizePizzeria(
          (item ?? {}) as Partial<AiPizzeriaOption> & { whyFits?: string },
          i,
        ),
      )
      .filter((p): p is AiPizzeriaOption => Boolean(p))
      .slice(0, 2);
    return {
      pizzaCount: asNumber(data.pizzaCount),
      idealPizzaCount: asNumber(data.idealPizzaCount),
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
  const pizzaMatch = text.match(/Number of pizza:\s*([0-9]+)/i);
  const pizzaCount = pizzaMatch ? Number(pizzaMatch[1]) : null;
  const idealMatch = text.match(/Ideal pizzas for guests:\s*([0-9]+)/i);
  const idealPizzaCount = idealMatch ? Number(idealMatch[1]) : null;
  const budgetCheck = text.match(/Budget check:\s*(realistic|not realistic)/i);
  const budgetRealistic = budgetCheck
    ? budgetCheck[1].toLowerCase() === "realistic"
    : null;
  const noteMatch = text.match(/Budget note:\s*(.+)/i);
  const budgetNote = noteMatch?.[1]?.trim() ?? null;

  const blocks = [
    ...text.matchAll(
      /Pizzeria\s*([12])\s*:\s*([\s\S]*?)(?=Pizzeria\s*[12]\s*:|```|$)/gi,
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
    const option = normalizePizzeria(
      {
        name: field("Name"),
        address: field("Address"),
        why: field("Why it fits"),
        link: field("Link"),
        estimatedCostAud: asNumber(field("Estimated cost AUD")),
        etaMinutes: asNumber(field("ETA minutes")),
      },
      index,
    );
    if (option) pizzerias.push(option);
  }

  return {
    pizzaCount,
    idealPizzaCount,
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
