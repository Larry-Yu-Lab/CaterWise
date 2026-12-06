import type { NextApiRequest, NextApiResponse } from "next";

import type { AiAgentPayload, AiAgentReply } from "@/context/PlanningContext";
import { runPlanningEngine } from "@/lib/engine/planner";
import { DEFAULT_VENUE } from "@/lib/engine/vendors";

type RecommendRequest = {
  context?: AiAgentPayload;
  feedback?: string;
  feedbackHistory?: string[];
  previousReply?: AiAgentReply | null;
};

type Ok = { ok: true; reply: AiAgentReply };
type Fail = { ok: false; error: string };

async function geocodeAustralia(
  query: string,
): Promise<{ latitude: number; longitude: number }> {
  const trimmed = query.trim();
  if (!trimmed) return DEFAULT_VENUE;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 2500);

  try {
    const url = new URL("https://nominatim.openstreetmap.org/search");
    url.searchParams.set("q", trimmed);
    url.searchParams.set("format", "json");
    url.searchParams.set("countrycodes", "au");
    url.searchParams.set("limit", "1");

    const res = await fetch(url.toString(), {
      signal: ctrl.signal,
      headers: {
        Accept: "application/json",
        "User-Agent": "CaterWise-MVP/1.0",
      },
    });
    if (!res.ok) return DEFAULT_VENUE;
    const data = (await res.json()) as { lat?: string; lon?: string }[];
    const first = data[0];
    const lat = Number(first?.lat);
    const lon = Number(first?.lon);
    if (Number.isFinite(lat) && Number.isFinite(lon)) {
      return { latitude: lat, longitude: lon };
    }
    return DEFAULT_VENUE;
  } catch {
    return DEFAULT_VENUE;
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<Ok | Fail>,
) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  const body = (req.body ?? {}) as RecommendRequest;
  const context = body.context;

  if (!context || typeof context.guestCount !== "number") {
    return res
      .status(400)
      .json({ ok: false, error: "Valid event context is required" });
  }

  const hasCoords =
    context.locationCoords &&
    Number.isFinite(context.locationCoords.lat) &&
    Number.isFinite(context.locationCoords.lon);

  const coords = hasCoords
    ? {
        latitude: context.locationCoords!.lat,
        longitude: context.locationCoords!.lon,
      }
    : await geocodeAustralia(context.location ?? "");

  const reply = runPlanningEngine(context, coords, {
    feedback: body.feedback,
    feedbackHistory: body.feedbackHistory,
    previousReply: body.previousReply,
  });

  return res.status(200).json({ ok: true, reply });
}
