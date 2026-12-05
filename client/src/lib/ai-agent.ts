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
  "- From the event context, decide how many pizzas to order.",
  "- Recommend exactly 2 different real pizzerias near the venue address for comparison.",
  "- For each pizzeria estimate total order cost in AUD for that pizza count, and delivery ETA in minutes if known.",
  "",
  "Respond in this exact structure and nothing else:",
  "Number of pizza: <number>",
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
  '{"pizzaCount":0,"pizzerias":[{"name":"","address":"","why":"","link":"","estimatedCostAud":0,"etaMinutes":0},{"name":"","address":"","why":"","link":"","estimatedCostAud":0,"etaMinutes":0}]}',
  "```",
  "",
  "Rules:",
  "- Do NOT restate the full context.",
  "- Do NOT ask permission to search — answer now.",
  "- Do NOT discuss non-pizza topics.",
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

function parseJsonBlock(text: string): {
  pizzaCount: number | null;
  pizzerias: AiPizzeriaOption[];
} | null {
  const match =
    text.match(/```json\s*([\s\S]*?)```/i) ??
    text.match(/(\{[\s\S]*"pizzerias"[\s\S]*\})/);
  if (!match) return null;
  try {
    const data = JSON.parse(match[1]) as {
      pizzaCount?: unknown;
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
      pizzerias,
    };
  } catch {
    return null;
  }
}

function parseMarkdownFallback(text: string): {
  pizzaCount: number | null;
  pizzerias: AiPizzeriaOption[];
} {
  const pizzaMatch = text.match(/Number of pizza:\s*([0-9]+)/i);
  const pizzaCount = pizzaMatch ? Number(pizzaMatch[1]) : null;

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

  return { pizzaCount, pizzerias: pizzerias.slice(0, 2) };
}

export function parseAiAgentReply(text: string): {
  pizzaCount: number | null;
  pizzerias: AiPizzeriaOption[];
} {
  const fromJson = parseJsonBlock(text);
  if (fromJson && fromJson.pizzerias.length > 0) {
    return {
      pizzaCount: fromJson.pizzaCount,
      pizzerias: fromJson.pizzerias,
    };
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
}): Promise<AgentCallResult> {
  const prompt = args.prompt ?? PROCEED_AGENT_PROMPT;
  const response = await fetch("/api/ai/agent", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      settings: args.settings,
      context: args.context,
      prompt,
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
      pizzerias: parsed.pizzerias,
    },
  };
}
