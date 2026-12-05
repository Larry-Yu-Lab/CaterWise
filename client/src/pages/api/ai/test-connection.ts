import type { NextApiRequest, NextApiResponse } from "next";

type Body = {
  deployment?: string;
  provider?: string;
  baseUrl?: string;
  apiKey?: string;
  model?: string;
};

type Ok = { ok: true; detail: string };
type Fail = { ok: false; error: string };

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<Ok | Fail>,
) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  const body = (req.body ?? {}) as Body;
  const provider = (body.provider ?? "").trim();
  const baseUrl = (body.baseUrl ?? "").trim().replace(/\/$/, "");
  const apiKey = (body.apiKey ?? "").trim();
  const model = (body.model ?? "").trim();
  const deployment = (body.deployment ?? "").trim();

  if (!provider || !model) {
    return res
      .status(400)
      .json({ ok: false, error: "Provider and model are required" });
  }

  if (deployment === "remote" && !apiKey && provider !== "ollama") {
    return res.status(400).json({ ok: false, error: "API key is required" });
  }

  if (!baseUrl) {
    return res.status(400).json({ ok: false, error: "Base URL is required" });
  }

  try {
    const result = await probe({
      provider,
      baseUrl,
      apiKey,
      model,
    });
    if (!result.ok) {
      return res.status(200).json(result);
    }
    return res.status(200).json(result);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Connection test failed";
    return res.status(200).json({ ok: false, error: message });
  }
}

async function probe(args: {
  provider: string;
  baseUrl: string;
  apiKey: string;
  model: string;
}): Promise<Ok | Fail> {
  const { provider, baseUrl, apiKey, model } = args;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);

  try {
    if (provider === "ollama") {
      const url = `${baseUrl}/api/tags`;
      const response = await fetch(url, { signal: ctrl.signal });
      if (!response.ok) {
        return {
          ok: false,
          error: `Ollama responded ${response.status} at ${url}`,
        };
      }
      const data = (await response.json()) as {
        models?: { name?: string }[];
      };
      const names = (data.models ?? []).map((m) => m.name ?? "");
      const match = names.some(
        (n) => n === model || n.startsWith(`${model}:`) || n.startsWith(model),
      );
      if (names.length === 0) {
        return {
          ok: false,
          error: "Ollama is reachable but has no models pulled",
        };
      }
      if (!match) {
        return {
          ok: false,
          error: `Ollama is up, but model "${model}" was not found. Available: ${names.slice(0, 5).join(", ")}`,
        };
      }
      return { ok: true, detail: `Ollama reachable; model ${model} found` };
    }

    if (provider === "anthropic") {
      const response = await fetch(`${baseUrl}/v1/models`, {
        signal: ctrl.signal,
        headers: {
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
        },
      });
      if (!response.ok) {
        const text = await response.text();
        return {
          ok: false,
          error: `Anthropic ${response.status}: ${text.slice(0, 180)}`,
        };
      }
      return { ok: true, detail: "Anthropic API key accepted" };
    }

    if (provider === "gemini") {
      const url = `${baseUrl}/models?key=${encodeURIComponent(apiKey)}`;
      const response = await fetch(url, { signal: ctrl.signal });
      if (!response.ok) {
        const text = await response.text();
        return {
          ok: false,
          error: `Gemini ${response.status}: ${text.slice(0, 180)}`,
        };
      }
      return { ok: true, detail: "Gemini API key accepted" };
    }

    // OpenAI + OpenAI-compatible
    const response = await fetch(`${baseUrl}/models`, {
      signal: ctrl.signal,
      headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : undefined,
    });
    if (!response.ok) {
      const text = await response.text();
      return {
        ok: false,
        error: `Provider ${response.status}: ${text.slice(0, 180)}`,
      };
    }
    return {
      ok: true,
      detail:
        provider === "openai"
          ? "OpenAI API key accepted"
          : "OpenAI-compatible endpoint reachable",
    };
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      return { ok: false, error: "Connection timed out" };
    }
    const message =
      err instanceof Error ? err.message : "Could not reach provider";
    if (provider === "ollama") {
      return {
        ok: false,
        error: `No local Ollama at ${baseUrl}. Start Ollama or pick a remote provider. (${message})`,
      };
    }
    return { ok: false, error: message };
  } finally {
    clearTimeout(timer);
  }
}
